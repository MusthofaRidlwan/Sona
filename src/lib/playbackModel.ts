// Logika pemilihan lagu berikutnya/sebelumnya sebagai fungsi murni (tanpa React, database, atau audio).
// Antrean (QueueState) tidak pernah diubah urutannya oleh Shuffle: Shuffle hanya memilih indeks.

import type { QueueRepeat, QueueState } from './queueModel'

/** Previous mengulang lagu saat ini jika sudah diputar LEBIH dari sekian detik. */
export const PREVIOUS_RESTART_SECONDS = 3

export interface PlaybackContext {
  queue: QueueState
  repeat: QueueRepeat
  shuffle: boolean
  /** ID lagu yang bisa diputar (ada di library dan belum gagal dimuat). */
  available: ReadonlySet<string>
  /** Shuffle: ID yang sudah diputar pada siklus acak ini (termasuk lagu aktif). */
  cycle: readonly string[]
  /** Shuffle: riwayat putar berurutan; elemen terakhir = lagu aktif. */
  history?: readonly string[]
  rng?: () => number
}

export type StopReason = 'empty' | 'end' | 'unavailable'

export type NextResolution =
  | { kind: 'go'; index: number; newCycle?: boolean }
  | { kind: 'replay' }
  | { kind: 'stop'; reason: StopReason }

export type PrevResolution =
  | { kind: 'restart' }
  | { kind: 'go'; index: number; historyLength?: number }
  | { kind: 'stop'; reason: 'empty' | 'unavailable' }

const pick = (pool: number[], rng: () => number) => pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]

/**
 * Tentukan langkah berikutnya.
 * auto = true: lagu selesai sendiri (natural end). auto = false: pengguna menekan Next.
 *  - Linear mengikuti urutan antrean; di ujung antrean: Repeat Off berhenti (hanya auto), All kembali ke awal.
 *    Next manual di ujung selalu kembali ke awal (perilaku V1).
 *  - Repeat One + auto: ulangi lagu yang sama. Next manual tetap pindah lagu.
 *  - Shuffle: memilih acak lagu yang belum diputar pada siklus ini, tidak pernah langsung lagu yang sama.
 *    Siklus habis: Repeat Off berhenti (auto), selain itu siklus baru dimulai.
 *  - Lagu yang tidak tersedia dilewati.
 */
export function resolveNext(ctx: PlaybackContext, auto: boolean): NextResolution {
  const { queue, repeat, shuffle, available } = ctx
  const ids = queue.trackIds
  const n = ids.length
  if (!n) return { kind: 'stop', reason: 'empty' }
  const ok = (i: number) => available.has(ids[i])
  if (!ids.some((_, i) => ok(i))) return { kind: 'stop', reason: 'unavailable' }

  const currentOk = queue.index != null && ok(queue.index)
  if (auto && repeat === 'one' && currentOk) return { kind: 'replay' }

  if (shuffle) {
    const rng = ctx.rng ?? Math.random
    const currentId = queue.index != null ? ids[queue.index] : null
    const others = ids.map((_, i) => i).filter((i) => ok(i) && ids[i] !== currentId)
    const played = new Set(ctx.cycle)
    const unplayed = others.filter((i) => !played.has(ids[i]))
    if (unplayed.length) return { kind: 'go', index: pick(unplayed, rng) }
    if (auto && repeat === 'off') return { kind: 'stop', reason: 'end' }
    if (others.length) return { kind: 'go', index: pick(others, rng), newCycle: true }
    // Hanya lagu aktif yang tersedia.
    return currentOk ? { kind: 'replay' } : { kind: 'stop', reason: 'unavailable' }
  }

  const start = queue.index ?? -1
  for (let step = 1; step <= n; step++) {
    let i = start + step
    if (i >= n) {
      if (auto && repeat === 'off') return { kind: 'stop', reason: 'end' }
      i = i % n
    }
    if (ok(i)) return { kind: 'go', index: i }
  }
  return { kind: 'stop', reason: 'unavailable' }
}

/**
 * Tentukan langkah Previous.
 *  - Lagu sudah berjalan > 3 detik: ulangi lagu ini.
 *  - Shuffle: kembali ke lagu yang diputar sebelumnya (riwayat putar).
 *  - Linear: lagu sebelumnya di antrean; di lagu pertama: Repeat All lompat ke terakhir, selain itu ulangi lagu ini.
 */
export function resolvePrev(ctx: PlaybackContext, positionSeconds: number): PrevResolution {
  const { queue, repeat, shuffle, available } = ctx
  const ids = queue.trackIds
  const n = ids.length
  if (!n) return { kind: 'stop', reason: 'empty' }
  const ok = (i: number) => available.has(ids[i])
  if (!ids.some((_, i) => ok(i))) return { kind: 'stop', reason: 'unavailable' }

  const currentOk = queue.index != null && ok(queue.index)
  if (currentOk && positionSeconds > PREVIOUS_RESTART_SECONDS) return { kind: 'restart' }

  if (shuffle) {
    const history = ctx.history ?? []
    const currentId = queue.index != null ? ids[queue.index] : null
    for (let k = history.length - 2; k >= 0; k--) {
      if (history[k] === currentId) continue
      const i = ids.indexOf(history[k])
      if (i !== -1 && ok(i)) return { kind: 'go', index: i, historyLength: k + 1 }
    }
    return currentOk ? { kind: 'restart' } : { kind: 'go', index: ids.findIndex((_, i) => ok(i)) }
  }

  const start = queue.index ?? n
  for (let step = 1; step <= n; step++) {
    let i = start - step
    if (i < 0) {
      if (repeat !== 'all') break
      i = ((i % n) + n) % n
    }
    if (ok(i)) return { kind: 'go', index: i }
  }
  return currentOk ? { kind: 'restart' } : { kind: 'stop', reason: 'unavailable' }
}
