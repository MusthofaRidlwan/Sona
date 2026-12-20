import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as memoryDb from '../test/memoryDb'
import { createAudioHarness, library } from '../test/audioHarness'
import { setPlaybackPosition } from './playbackClock'
import { useQueue } from './queue'
import { currentTrackId } from './queueModel'
import { usePlayer } from './store'

vi.mock('./db', () => import('../test/memoryDb'))

const h = createAudioHarness()

const player = () => usePlayer.getState()
const queue = () => useQueue.getState()
const cur = () => player().currentId
const qIds = () => queue().trackIds
const qCur = () => currentTrackId(queue())
const run = (fn: () => void) => act(async () => fn())

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

beforeEach(() => {
  memoryDb.reset()
  setPlaybackPosition(0)
  usePlayer.setState({
    tracks: [],
    currentId: null,
    playing: false,
    shuffle: false,
    repeat: 'off',
    importing: null,
    notice: null,
    failedIds: [],
    history: [],
    cycle: [],
    restartCount: 0,
  })
  useQueue.setState({ trackIds: [], index: null, loaded: false, persistError: null })
  h.st.paused = true
  h.st.ended = false
  h.st.currentTime = 0
  h.st.urls = 0
  h.play.mockClear()
  h.pause.mockClear()
  h.revoke.mockClear()
  h.install()
})

afterEach(() => h.unmount())

describe('Next dan Previous berdasarkan Queue', () => {
  it('Next mengikuti urutan antrean, bukan urutan library; antrean tidak berubah', async () => {
    await h.mount(library(['a', 'b', 'c'])) // urutan library: a, b, c
    await run(() => player().playList(['c', 'a', 'b'], 'c'))
    expect(cur()).toBe('c')

    await run(() => player().next())
    expect(cur()).toBe('a')
    expect(h.el().getAttribute('src')).toBe('blob:mock-2') // audio benar-benar memuat lagu baru
    await run(() => player().next())
    expect(cur()).toBe('b')

    expect(qIds()).toEqual(['c', 'a', 'b'])
    expect(qCur()).toBe('b')
  })

  it('memutar lagu dari library menjadikan urutan library saat itu sebagai antrean awal', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().play('b'))
    expect(qIds()).toEqual(['a', 'b', 'c'])
    expect(qCur()).toBe('b')
    await run(() => player().next())
    expect(cur()).toBe('c')
  })

  it('playQueueItem memutar item antrean tertentu tanpa mengubah antrean', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['c', 'a', 'b'], 'c'))
    await run(() => player().playQueueItem(2))
    expect(cur()).toBe('b')
    expect(qIds()).toEqual(['c', 'a', 'b'])
    expect(qCur()).toBe('b')
  })

  it('Previous: lagu berjalan <= 3 detik pindah ke lagu sebelumnya di antrean', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['c', 'a', 'b'], 'a'))
    await h.fireTimeUpdate(1)
    await run(() => player().prev())
    expect(cur()).toBe('c')
    expect(qCur()).toBe('c')

    await run(() => player().playList(['c', 'a', 'b'], 'a'))
    await h.fireTimeUpdate(3) // tepat 3 detik: belum "lebih dari 3"
    await run(() => player().prev())
    expect(cur()).toBe('c')
  })

  it('Previous: lagu berjalan > 3 detik mengulang lagu saat ini dari awal', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['c', 'a', 'b'], 'a'))
    await h.fireTimeUpdate(3.5)
    const restarts = player().restartCount
    const plays = h.play.mock.calls.length

    await run(() => player().prev())

    expect(cur()).toBe('a') // tetap lagu yang sama
    expect(qCur()).toBe('a')
    expect(player().restartCount).toBe(restarts + 1)
    expect(h.st.currentTime).toBe(0) // audio benar-benar kembali ke awal
    expect(h.play.mock.calls.length).toBeGreaterThan(plays) // dan diputar
    expect(player().playing).toBe(true)
  })

  it('Previous di lagu pertama: mengulang lagu ini (Repeat Off) atau lompat ke terakhir (Repeat All)', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'a'))
    await h.fireTimeUpdate(1)
    const restarts = player().restartCount
    await run(() => player().prev())
    expect(cur()).toBe('a')
    expect(player().restartCount).toBe(restarts + 1)

    await run(() => player().cycleRepeat()) // off -> all
    await run(() => player().prev())
    expect(cur()).toBe('c')
  })

  it('Previous dipanggil dari tombol UI (menerima event klik sebagai argumen) tetap benar', async () => {
    await h.mount(library(['a', 'b']))
    await run(() => player().playList(['a', 'b'], 'b'))
    await run(() => (player().prev as unknown as (e: unknown) => void)(new Event('click')))
    expect(cur()).toBe('a')
  })
})

describe('Shuffle', () => {
  const ids = ['a', 'b', 'c', 'd', 'e']

  it('memilih acak tanpa langsung mengulang lagu yang sama, dan urutan antrean tidak berubah', async () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(11))
    await h.mount(library(ids))
    await run(() => player().playList(ids, 'a'))
    await run(() => player().toggleShuffle())

    const seq = [cur()!]
    for (let i = 0; i < 40; i++) {
      await run(() => player().next())
      seq.push(cur()!)
      expect(qCur()).toBe(cur()) // antrean selalu selaras dengan lagu aktif
    }
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1])
    expect([...seq.slice(0, 5)].sort()).toEqual(ids) // siklus pertama memutar semua lagu sekali
    expect(qIds()).toEqual(ids) // urutan asli tidak diacak
  })

  it('Shuffle dengan RNG ekstrem (selalu 0 / hampir 1) tetap tidak mengulang lagu yang sama', async () => {
    for (const value of [0, 0.999999]) {
      vi.spyOn(Math, 'random').mockReturnValue(value)
      await h.mount(library(ids))
      await run(() => player().playList(ids, 'c'))
      await run(() => player().toggleShuffle())
      let previous = cur()
      for (let i = 0; i < 12; i++) {
        await run(() => player().next())
        expect(cur()).not.toBe(previous)
        previous = cur()
      }
      await h.unmount()
      usePlayer.setState({ shuffle: false, cycle: [], history: [] })
      h.install()
    }
  })

  it('mematikan Shuffle tidak merusak antrean: Next kembali linear dari posisi lagu aktif', async () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(5))
    await h.mount(library(ids))
    await run(() => player().playList(ids, 'a'))
    await run(() => player().toggleShuffle())
    await run(() => player().next())
    await run(() => player().next())
    const here = qIds().indexOf(cur()!)

    await run(() => player().toggleShuffle()) // matikan
    expect(qIds()).toEqual(ids)
    expect(qCur()).toBe(cur())
    await run(() => player().next())
    expect(cur()).toBe(ids[(here + 1) % ids.length])
  })

  it('Previous saat Shuffle kembali ke lagu yang diputar sebelumnya', async () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(9))
    await h.mount(library(ids))
    await run(() => player().playList(ids, 'a'))
    await run(() => player().toggleShuffle())
    const played = [cur()!]
    for (let i = 0; i < 3; i++) {
      await run(() => player().next())
      played.push(cur()!)
    }
    for (let k = played.length - 2; k >= 0; k--) {
      await run(() => player().prev())
      expect(cur()).toBe(played[k])
    }
    // Riwayat habis: Previous berikutnya mengulang lagu pertama.
    const restarts = player().restartCount
    await run(() => player().prev())
    expect(cur()).toBe(played[0])
    expect(player().restartCount).toBe(restarts + 1)
  })

  it('Shuffle + Repeat Off: berhenti setelah semua lagu diputar sekali; Repeat All melanjutkan siklus baru', async () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(21))
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'a'))
    await run(() => player().toggleShuffle())
    await h.fireEnded()
    await h.fireEnded()
    expect(player().playing).toBe(true)
    await h.fireEnded() // lagu ke-3 selesai, siklus habis
    expect(player().playing).toBe(false)

    await run(() => player().setPlaying(true))
    await run(() => player().cycleRepeat()) // all
    await h.fireEnded()
    expect(player().playing).toBe(true)
  })
})

describe('Repeat dan natural track end', () => {
  it('Repeat Off: lanjut ke lagu berikutnya, lalu berhenti setelah lagu terakhir', async () => {
    await h.mount(library(['a', 'b']))
    await run(() => player().playList(['a', 'b'], 'a'))

    await h.fireEnded()
    expect(cur()).toBe('b')
    expect(player().playing).toBe(true)

    const plays = h.play.mock.calls.length
    await h.fireEnded()
    expect(cur()).toBe('b') // tetap di lagu terakhir
    expect(player().playing).toBe(false)
    expect(h.play.mock.calls.length).toBe(plays) // tidak memutar apa pun lagi
    expect(h.el().getAttribute('src')).toBe('blob:mock-2')
  })

  it('Repeat All: setelah lagu terakhir kembali ke awal antrean', async () => {
    await h.mount(library(['a', 'b']))
    await run(() => player().playList(['a', 'b'], 'b'))
    await run(() => player().cycleRepeat()) // all
    await h.fireEnded()
    expect(cur()).toBe('a')
    expect(qCur()).toBe('a')
    expect(player().playing).toBe(true)
  })

  it('Repeat All dengan antrean satu lagu: lagu yang sama diulang dari awal', async () => {
    await h.mount(library(['a']))
    await run(() => player().playList(['a'], 'a'))
    await run(() => player().cycleRepeat()) // all
    await h.fireTimeUpdate(150)
    const restarts = player().restartCount
    await h.fireEnded()
    expect(cur()).toBe('a')
    expect(player().restartCount).toBe(restarts + 1)
    expect(h.st.currentTime).toBe(0)
    expect(player().playing).toBe(true)
  })

  it('Repeat One: elemen audio di-loop; bila event ended tetap datang, lagu yang sama diulang; Next manual tetap pindah', async () => {
    await h.mount(library(['a', 'b']))
    await run(() => player().playList(['a', 'b'], 'a'))
    await run(() => player().cycleRepeat())
    await run(() => player().cycleRepeat()) // one
    expect(player().repeat).toBe('one')
    expect(h.el().loop).toBe(true)

    const restarts = player().restartCount
    await h.fireEnded()
    expect(cur()).toBe('a')
    expect(player().restartCount).toBe(restarts + 1)
    expect(player().playing).toBe(true)

    await run(() => player().next())
    expect(cur()).toBe('b')
  })

  it('natural ended memajukan antrean TEPAT sekali walau event ended datang ganda', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'a'))
    const plays = h.play.mock.calls.length

    await h.fireEnded(3) // tiga event ended untuk lagu yang sama

    expect(cur()).toBe('b') // bukan 'c'
    expect(qCur()).toBe('b')
    expect(h.play.mock.calls.length).toBe(plays + 1)

    await h.fireEnded() // lagu berikutnya selesai: penanda direset, lanjut normal
    expect(cur()).toBe('c')
  })

  it('event ended basi (sumber sudah diganti) tidak memicu Next', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'a'))
    await run(() => player().next()) // pindah manual ke b
    await h.fireStaleEnded() // event tertunda dari lagu a
    expect(cur()).toBe('b')
    expect(h.el().getAttribute('src')).toBe('blob:mock-2')
  })

  it('trackEnded untuk lagu yang bukan lagu aktif diabaikan', async () => {
    await h.mount(library(['a', 'b']))
    await run(() => player().playList(['a', 'b'], 'a'))
    await run(() => player().trackEnded('b'))
    expect(cur()).toBe('a')
  })
})

describe('Queue kosong', () => {
  it('Next dan Previous tanpa antrean tidak error dan tidak mengubah state', async () => {
    await h.mount(library(['a', 'b']))
    await run(() => player().next())
    await run(() => player().prev())
    await run(() => player().next(true))
    expect(cur()).toBeNull()
    expect(player().playing).toBe(false)
    expect(player().notice).toBeNull()
    expect(h.play).not.toHaveBeenCalled()
  })

  it('playList kosong menolak dengan pesan dan tidak menyentuh antrean yang ada', async () => {
    await h.mount(library(['a', 'b']))
    await run(() => player().playList(['a', 'b'], 'a'))
    await run(() => player().playList([]))
    await run(() => player().playList(['hantu']))
    expect(player().notice?.kind).toBe('warning')
    expect(qIds()).toEqual(['a', 'b'])
    expect(cur()).toBe('a')
  })

  it('antrean dikosongkan dari luar saat memutar: pemutaran berhenti dan audio dilepas', async () => {
    await h.mount(library(['a', 'b']))
    await run(() => player().playList(['a', 'b'], 'a'))
    await run(() => queue().clear())
    expect(cur()).toBeNull()
    expect(player().playing).toBe(false)
    expect(h.st.paused).toBe(true)
    expect(h.el().hasAttribute('src')).toBe(false)
  })
})

describe('Lagu dihapus saat diputar', () => {
  it('menghapus lagu aktif menghentikan audio, antrean kehilangan lagu itu, dan ended basi tidak memicu Next', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'b'))

    await act(async () => {
      await player().remove('b')
    })

    expect(cur()).toBeNull()
    expect(player().playing).toBe(false)
    expect(h.st.paused).toBe(true)
    expect(h.el().hasAttribute('src')).toBe(false)
    expect(qIds()).toEqual(['a', 'c'])

    const plays = h.play.mock.calls.length
    await h.fireStaleEnded() // penghentian akibat penghapusan bukan "natural end"
    expect(cur()).toBeNull()
    expect(h.play.mock.calls.length).toBe(plays)
  })

  it('setelah lagu aktif dihapus, Next memulai dari lagu yang menggantikannya di antrean', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'b'))
    await act(async () => {
      await player().remove('b')
    })
    await run(() => player().next())
    expect(cur()).toBe('c')
    expect(qCur()).toBe('c')
  })

  it('menghapus lagu lain tidak mengganggu lagu yang sedang diputar dan menjaga indeks antrean', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'c'))
    await act(async () => {
      await player().remove('a')
    })
    expect(cur()).toBe('c')
    expect(player().playing).toBe(true)
    expect(h.st.paused).toBe(false)
    expect(qIds()).toEqual(['b', 'c'])
    expect(qCur()).toBe('c')
  })
})

describe('Lagu tidak tersedia atau gagal dimuat', () => {
  it('ID di antrean yang tidak ada di library dilewati oleh Next dan Previous', async () => {
    await h.mount(library(['a', 'b']))
    queue().setQueue(['a', 'ghost', 'b'], 0)
    usePlayer.setState({ currentId: 'a', playing: true })
    await act(async () => {})

    await run(() => player().next())
    expect(cur()).toBe('b')
    await run(() => player().prev())
    expect(cur()).toBe('a')
  })

  it('gagal dimuat: lanjut menurut urutan antrean (bukan library), berhenti di akhir, tanpa retry tanpa akhir', async () => {
    await h.mount(library(['a', 'b', 'c'])) // urutan library a, b, c
    await run(() => player().playList(['b', 'a', 'c'], 'b'))
    const plays = h.play.mock.calls.length

    await h.fireError(4)
    expect(cur()).toBe('a') // urutan antrean, bukan 'c' (urutan library)
    expect(qCur()).toBe('a')
    expect(player().notice?.message).toMatch(/tidak didukung/i)

    await h.fireError(3)
    expect(cur()).toBe('c')
    await h.fireError(4) // lagu terakhir pun gagal, Repeat Off
    expect(player().playing).toBe(false)
    expect(player().notice?.message).toMatch(/akhir antrean|tidak ada lagu lain/i)
    expect(h.play.mock.calls.length - plays).toBe(2) // a dan c dicoba tepat sekali masing-masing
  })

  it('Repeat One tidak membuat lagu rusak diulang terus: error melompat ke lagu berikutnya', async () => {
    await h.mount(library(['a', 'b']))
    await run(() => player().playList(['a', 'b'], 'a'))
    await run(() => player().cycleRepeat())
    await run(() => player().cycleRepeat()) // one
    await h.fireError(4)
    expect(cur()).toBe('b')
    expect(player().playing).toBe(true)
  })

  it('semua lagu gagal dengan Repeat All: berhenti setelah tiap lagu dicoba sekali', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'a'))
    await run(() => player().cycleRepeat()) // all
    const plays = h.play.mock.calls.length
    for (let i = 0; i < 3; i++) await h.fireError(4)
    expect(player().playing).toBe(false)
    expect(h.play.mock.calls.length - plays).toBe(2)
    expect(player().notice?.message).toMatch(/tidak ada lagu lain/i)
  })

  it('lagu berikutnya yang benar-benar berbunyi mengakhiri rangkaian error', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'a'))
    await h.fireError(4)
    expect(player().failedIds).toEqual(['a'])
    await h.fireAudible()
    expect(player().failedIds).toEqual([])
  })
})

describe('Sinkronisasi state playback dan Queue', () => {
  it('lagu aktif, antrean, dan antrean tersimpan selalu selaras setelah serangkaian aksi', async () => {
    await h.mount(library(['a', 'b', 'c', 'd']))
    await run(() => player().playList(['d', 'b', 'a', 'c'], 'b'))
    for (const action of [() => player().next(), () => player().next(), () => player().prev(), () => player().playQueueItem(0)]) {
      await run(action)
      expect(qCur()).toBe(cur())
    }
    await vi.waitFor(() =>
      expect(memoryDb.storedQueue()).toMatchObject({ trackIds: ['d', 'b', 'a', 'c'], index: queue().index }),
    )
  })

  it('memindahkan item antrean dari luar tidak mengganti lagu yang sedang diputar', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'a'))
    const src = h.el().getAttribute('src')
    await run(() => queue().move(0, 2))
    expect(qIds()).toEqual(['b', 'c', 'a'])
    expect(cur()).toBe('a')
    expect(qCur()).toBe('a')
    expect(h.el().getAttribute('src')).toBe(src) // audio tidak dimuat ulang
    await run(() => player().next()) // dari posisi terakhir kembali ke awal antrean
    expect(cur()).toBe('b')
  })

  it('menambah lagu sebagai "berikutnya" dari luar mengubah urutan Next tanpa mengganti lagu aktif', async () => {
    await h.mount(library(['a', 'b', 'c', 'd']))
    await run(() => player().playList(['a', 'b', 'c'], 'a'))
    await run(() => queue().enqueue(['d'], 'next'))
    expect(cur()).toBe('a')
    await run(() => player().next())
    expect(cur()).toBe('d')
  })

  it('menghapus lagu non-aktif dari antrean (dari luar) tidak mengganggu pemutaran', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'b'))
    await run(() => queue().removeTrack('a'))
    expect(cur()).toBe('b')
    expect(qCur()).toBe('b')
    expect(player().playing).toBe(true)
    expect(h.st.paused).toBe(false)
  })

  it('menghapus lagu AKTIF dari antrean (dari luar): pemutaran mengikuti lagu pengganti di antrean', async () => {
    await h.mount(library(['a', 'b', 'c']))
    await run(() => player().playList(['a', 'b', 'c'], 'b'))
    await run(() => queue().removeAt(1))
    expect(cur()).toBe('c')
    expect(qCur()).toBe('c')
    expect(player().playing).toBe(true)
    expect(h.el().getAttribute('src')).toBe('blob:mock-2')

    await run(() => queue().removeAt(1)) // pengganti terakhir ikut dihapus: tidak ada lagi yang bisa diputar
    expect(cur()).toBeNull()
    expect(player().playing).toBe(false)
  })

  it('Shuffle dan Repeat dari state/Settings dipakai engine; pengaturan tidak mengubah antrean', async () => {
    await h.mount(library(['a', 'b', 'c']))
    usePlayer.setState({ shuffle: false, repeat: 'all' }) // seperti hasil pemulihan Settings saat start
    await run(() => player().playList(['a', 'b', 'c'], 'c'))
    await h.fireEnded()
    expect(cur()).toBe('a') // Repeat All dari Settings berlaku
    expect(qIds()).toEqual(['a', 'b', 'c'])
  })
})
