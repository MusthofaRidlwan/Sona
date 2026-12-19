// @vitest-environment node
import { openDB } from 'idb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetIndexedDB } from '../test/idb'

const V1_ROWS = () => [
  {
    id: 'lengkap',
    title: 'Lagu Lengkap',
    artist: 'Artis A',
    album: 'Album A',
    duration: 215.5,
    addedAt: 3000,
    file: new Blob(['AUDIO-LENGKAP'], { type: 'audio/mpeg' }),
    cover: new Blob(['COVER-LENGKAP'], { type: 'image/jpeg' }),
  },
  {
    id: 'tanpa-cover',
    title: 'Tanpa Cover',
    artist: 'Artis B',
    album: 'Album B',
    duration: 60,
    addedAt: 2000,
    file: new Blob(['AUDIO-TANPA-COVER'], { type: 'audio/flac' }),
  },
  // Data lama yang tidak lengkap: hanya id + audio.
  { id: 'tidak-lengkap', file: new Blob(['AUDIO-TIDAK-LENGKAP'], { type: 'audio/mpeg' }) },
  // Rusak: tanpa audio sama sekali.
  { id: 'rusak', title: 'Tanpa audio', addedAt: 500 },
]

/** Buat database persis seperti yang dibuat V1 (skema versi 1) lalu isi dengan data pengguna. */
async function openV1(rows = V1_ROWS(), keepOpen = false) {
  const raw = await openDB('musik-ku', 1, {
    upgrade(db) {
      const store = db.createObjectStore('tracks', { keyPath: 'id' })
      store.createIndex('by-added', 'addedAt')
    },
  })
  for (const row of rows) await raw.put('tracks', row)
  if (!keepOpen) raw.close()
  return raw
}

beforeEach(() => {
  resetIndexedDB()
  vi.spyOn(console, 'warn').mockImplementation(() => {}) // peringatan "record dilewati" memang diharapkan di sini
})

describe('migrasi database v1 -> v2', () => {
  it('melestarikan semua lagu, metadata, artwork, dan Blob audio', async () => {
    await openV1()
    const db = await import('./db')

    const tracks = await db.getAllTracks()
    expect(tracks.map((t) => t.id)).toEqual(['lengkap', 'tanpa-cover', 'tidak-lengkap']) // urut terbaru di atas

    const full = tracks.find((t) => t.id === 'lengkap')!
    expect(full).toMatchObject({ title: 'Lagu Lengkap', artist: 'Artis A', album: 'Album A', duration: 215.5, addedAt: 3000 })
    expect(await full.file.text()).toBe('AUDIO-LENGKAP')
    expect(full.file.type).toBe('audio/mpeg')
    expect(await full.cover!.text()).toBe('COVER-LENGKAP')

    const noCover = tracks.find((t) => t.id === 'tanpa-cover')!
    expect(noCover.cover).toBeUndefined()
    expect(await noCover.file.text()).toBe('AUDIO-TANPA-COVER')
  })

  it('tidak ada record yang dihapus atau ditulis ulang, termasuk yang tidak lengkap/rusak', async () => {
    await openV1()
    const { getDb } = await import('./db')
    const raw = await getDb()

    expect(raw.version).toBe(2)
    const rows = await raw.getAll('tracks')
    expect(rows).toHaveLength(4) // rekaman rusak pun tetap ada di disk
    const incomplete = rows.find((r) => r.id === 'tidak-lengkap') as unknown as Record<string, unknown>
    expect(incomplete.artist).toBeUndefined() // tidak "diperbaiki" dengan menulis ulang
    expect(incomplete.title).toBeUndefined()
    expect(rows.some((r) => r.id === 'rusak')).toBe(true)
    expect(raw.transaction('tracks').store.indexNames.contains('by-added')).toBe(true)
  })

  it('record tidak lengkap dibaca dengan nilai bawaan; record tanpa audio dilewati dari daftar', async () => {
    await openV1()
    const db = await import('./db')
    const t = (await db.getAllTracks()).find((x) => x.id === 'tidak-lengkap')!
    expect(t).toMatchObject({
      title: 'Tanpa judul',
      artist: 'Artis tidak diketahui',
      album: 'Album tidak diketahui',
      duration: 0,
      addedAt: 0,
    })
    expect(await t.file.text()).toBe('AUDIO-TIDAK-LENGKAP')
    expect((await db.getAllTracks()).some((x) => x.id === 'rusak')).toBe(false)
  })

  it('menambah semua store baru dan semuanya kosong', async () => {
    await openV1()
    const { getDb } = await import('./db')
    const raw = await getDb()
    expect([...raw.objectStoreNames].sort()).toEqual(['favorites', 'playlists', 'queue', 'settings', 'tracks'])
    for (const name of ['favorites', 'playlists', 'queue', 'settings'] as const) {
      expect(await raw.count(name)).toBe(0)
    }
  })

  it('membuka ulang database v2 tidak mengubah data', async () => {
    await openV1()
    let db = await import('./db')
    const first = (await db.getAllTracks()).map((t) => [t.id, t.title, t.addedAt])
    ;(await db.getDb()).close()
    vi.resetModules()
    db = await import('./db')
    expect((await db.getAllTracks()).map((t) => [t.id, t.title, t.addedAt])).toEqual(first)
    expect((await db.getDb()).version).toBe(2)
  })

  it('instalasi baru (tanpa database lama) membuat semua store', async () => {
    const { getDb, getAllTracks } = await import('./db')
    const raw = await getDb()
    expect([...raw.objectStoreNames].sort()).toEqual(['favorites', 'playlists', 'queue', 'settings', 'tracks'])
    expect(await getAllTracks()).toEqual([])
  })

  it('upgrade yang gagal di tengah jalan dibatalkan: data v1 utuh dan versi tetap 1', async () => {
    await openV1()
    const { migrate } = await import('./db')

    await expect(
      openDB('musik-ku', 2, {
        upgrade(db, _old, _new, tx) {
          tx.done.catch(() => {}) // pembatalan transaksi memang diharapkan; jangan jadi unhandled rejection
          migrate(db as never, tx as never) // migrasi sudah menambah store...
          throw new Error('gagal setelah migrasi sebagian') // ...lalu ada kegagalan
        },
      }),
    ).rejects.toThrow()

    const after = await openDB('musik-ku') // tanpa versi: membuka versi yang ada
    expect(after.version).toBe(1)
    expect([...after.objectStoreNames]).toEqual(['tracks'])
    const rows = await after.getAll('tracks')
    expect(rows).toHaveLength(4)
    expect(await (rows.find((r) => r.id === 'lengkap')!.file as Blob).text()).toBe('AUDIO-LENGKAP')
    after.close()

    // Setelah kegagalan, migrasi yang benar tetap bisa berjalan dan data tetap utuh.
    const { getDb, getAllTracks } = await import('./db')
    expect((await getDb()).version).toBe(2)
    expect(await getAllTracks()).toHaveLength(3)
  })

  it('upgrade tertahan tab lama: pengguna diberi tahu, lalu selesai begitu tab lama ditutup, data utuh', async () => {
    const oldTab = await openV1(V1_ROWS(), true) // koneksi v1 masih terbuka (tab lama)
    const db = await import('./db')
    const blocked = vi.fn()
    db.onDbBlocked(blocked)

    const pending = db.getDb()
    await vi.waitFor(() => expect(blocked).toHaveBeenCalled())

    oldTab.close()
    const opened = await pending
    expect(opened.version).toBe(2)
    expect(await db.getAllTracks()).toHaveLength(3)
  })

  it('kegagalan membuka database tidak di-cache: percobaan berikutnya membuka koneksi baru, data tidak disentuh', async () => {
    await openV1()
    const future = await openDB('musik-ku', 5, {}) // versi lebih baru dari yang dikenal aplikasi
    future.close()
    const { getDb } = await import('./db')

    const first = getDb()
    await expect(first).rejects.toThrow() // VersionError: aplikasi lama tidak boleh menurunkan versi
    const second = getDb()
    expect(second).not.toBe(first)
    await expect(second).rejects.toThrow()

    const check = await openDB('musik-ku')
    expect(check.version).toBe(5)
    expect(await check.count('tracks')).toBe(4)
    check.close()
  })

  it('migrate() idempoten: aman dijalankan pada database yang sebagian sudah punya store baru', async () => {
    await openV1()
    // Database yang entah bagaimana sudah di v2 tetapi hanya punya salah satu store baru.
    const partial = await openDB('musik-ku', 2, {
      upgrade(db) {
        db.createObjectStore('settings', { keyPath: 'key' })
      },
    })
    await partial.put('settings', { key: 'theme', value: 'dark', updatedAt: 1 })
    partial.close()

    const { migrate } = await import('./db')
    const v3 = await openDB('musik-ku', 3, {
      upgrade(db, _old, _new, tx) {
        migrate(db as never, tx as never)
      },
    })
    expect([...v3.objectStoreNames].sort()).toEqual(['favorites', 'playlists', 'queue', 'settings', 'tracks'])
    expect(await v3.count('tracks')).toBe(4) // lagu utuh
    expect((await v3.get('settings', 'theme'))?.value).toBe('dark') // store yang sudah ada tidak disentuh
    v3.close()
  })
})
