import { parseBlob, selectCover } from 'music-metadata'
import { putTrack, type Track } from './db'

/** Baca tag (judul, artis, cover) dari file audio lalu simpan ke IndexedDB. */
export async function importFile(file: File): Promise<Track> {
  let title = file.name.replace(/\.[^.]+$/, '')
  let artist = 'Artis tidak diketahui'
  let album = 'Album tidak diketahui'
  let duration = 0
  let cover: Blob | undefined

  try {
    const meta = await parseBlob(file, { skipPostHeaders: true })
    title = meta.common.title ?? title
    artist = meta.common.artist ?? artist
    album = meta.common.album ?? album
    duration = meta.format.duration ?? 0
    const pic = selectCover(meta.common.picture)
    if (pic) cover = new Blob([pic.data as BlobPart], { type: pic.format })
  } catch {
    // File tanpa tag atau format tidak terbaca: pakai nama file saja.
  }

  const track: Track = {
    id: crypto.randomUUID(),
    title,
    artist,
    album,
    duration,
    addedAt: Date.now(),
    file,
    cover,
  }
  await putTrack(track)
  return track
}

export interface ImportFailure {
  name: string
  message: string
}

export interface ImportResult {
  imported: Track[]
  failed: ImportFailure[]
  /** File yang dilewati karena bukan audio yang didukung. */
  ignored: number
  /** File audio yang belum sempat diproses karena penyimpanan penuh. */
  notProcessed: number
  quotaExceeded: boolean
}

export function isQuotaError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false
  const err = e as { name?: string; code?: number; message?: string }
  return err.name === 'QuotaExceededError' || err.code === 22 || /quota/i.test(err.message ?? '')
}

function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}

/**
 * Impor beberapa file. Kegagalan satu file tidak membatalkan file lain.
 * Jika penyimpanan penuh, proses berhenti (file berikutnya pasti gagal juga)
 * dan hasil parsial dilaporkan, tidak dibuang.
 */
export async function importFiles(
  files: FileList | File[],
  onProgress?: (done: number, total: number) => void,
): Promise<ImportResult> {
  const all = Array.from(files)
  const list = all.filter((f) => f.type.startsWith('audio/') || /\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i.test(f.name))
  const result: ImportResult = {
    imported: [],
    failed: [],
    ignored: all.length - list.length,
    notProcessed: 0,
    quotaExceeded: false,
  }

  onProgress?.(0, list.length)
  for (let i = 0; i < list.length; i++) {
    try {
      result.imported.push(await importFile(list[i]))
    } catch (e) {
      result.failed.push({ name: list[i].name, message: errorText(e) })
      if (isQuotaError(e)) {
        result.quotaExceeded = true
        result.notProcessed = list.length - i - 1
        break
      }
    }
    onProgress?.(i + 1, list.length)
  }
  return result
}
