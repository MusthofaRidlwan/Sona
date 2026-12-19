// Pengganti ./db untuk tes: menyimpan di memori dan bisa dipaksa gagal.
import type { Track } from '../lib/db'

let rows = new Map<string, Track>()
let putCalls = 0
let failPut: ((track: Track, call: number) => unknown) | null = null
let failGetAllOnce = false
let deleteError: unknown = null

export function reset() {
  rows = new Map()
  putCalls = 0
  failPut = null
  failGetAllOnce = false
  deleteError = null
}
export function seed(tracks: Track[]) {
  for (const t of tracks) rows.set(t.id, t)
}
export function failPutWhen(fn: (track: Track, call: number) => unknown) {
  failPut = fn
}
export function failNextGetAll() {
  failGetAllOnce = true
}
export function failDeleteWith(err: unknown) {
  deleteError = err
}
export function putCount() {
  return putCalls
}

export async function getAllTracks(): Promise<Track[]> {
  if (failGetAllOnce) {
    failGetAllOnce = false
    throw new Error('getAll gagal')
  }
  return [...rows.values()].sort((a, b) => b.addedAt - a.addedAt)
}
export async function putTrack(track: Track) {
  putCalls++
  const err = failPut?.(track, putCalls)
  if (err) throw err
  rows.set(track.id, track)
}
export async function deleteTrack(id: string) {
  if (deleteError) throw deleteError
  rows.delete(id)
}
