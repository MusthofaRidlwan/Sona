// Harness tes: memasang hook useAudio ke elemen <audio> tiruan yang meniru perilaku browser
// (paused/ended/currentTime, event ended/error/timeupdate) di dalam jsdom.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { vi } from 'vitest'
import type { Track } from '../lib/db'
import { useAudio } from '../lib/useAudio'
import * as memoryDb from './memoryDb'
import { usePlayer } from '../lib/store'

const reactGlobal = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
reactGlobal.IS_REACT_ACT_ENVIRONMENT = true

export const track = (id: string, addedAt = 0, title = `Lagu ${id}`): Track => ({
  id,
  title,
  artist: 'Artis',
  album: 'Album',
  duration: 200,
  addedAt,
  file: new Blob([id]),
})

/** Library dengan urutan tampil a, b, c, ... (addedAt menurun). */
export const library = (ids: string[]) => ids.map((id, i) => track(id, 1000 - i))

function Harness() {
  const { bind } = useAudio()
  return createElement('audio', bind)
}

export function createAudioHarness() {
  const st = { paused: true, ended: false, currentTime: 0, urls: 0 }
  let root: Root | null = null
  let container: HTMLElement | null = null
  const restores: (() => void)[] = []

  const play = vi.fn(function () {
    st.paused = false
    st.ended = false
    return Promise.resolve()
  })
  const pause = vi.fn(() => {
    st.paused = true
  })
  const revoke = vi.fn()

  const defineOnProto = (name: string, descriptor: PropertyDescriptor) => {
    const original = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, name)
    Object.defineProperty(HTMLMediaElement.prototype, name, { configurable: true, ...descriptor })
    restores.push(() => {
      if (original) Object.defineProperty(HTMLMediaElement.prototype, name, original)
      else Reflect.deleteProperty(HTMLMediaElement.prototype, name)
    })
  }

  const el = () => container!.querySelector('audio')!

  return {
    st,
    play,
    pause,
    revoke,
    el,
    install() {
      defineOnProto('paused', { get: () => st.paused })
      defineOnProto('ended', { get: () => st.ended })
      defineOnProto('currentTime', { get: () => st.currentTime, set: (v: number) => void (st.currentTime = v) })
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play as never)
      vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause as never)
      vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
      URL.createObjectURL = vi.fn(() => `blob:mock-${++st.urls}`)
      URL.revokeObjectURL = revoke as never
    },
    async mount(tracks: Track[]) {
      memoryDb.seed(tracks)
      usePlayer.setState({ tracks })
      container = document.createElement('div')
      document.body.appendChild(container)
      root = createRoot(container)
      await act(async () => root!.render(createElement(Harness)))
    },
    async unmount() {
      if (root) await act(async () => root!.unmount())
      container?.remove()
      root = null
      container = null
      restores.splice(0).reverse().forEach((r) => r())
      vi.restoreAllMocks()
    },
    /** Lagu selesai sendiri. times > 1 mensimulasikan event 'ended' ganda. */
    async fireEnded(times = 1) {
      await act(async () => {
        st.ended = true
        st.paused = true
        for (let i = 0; i < times; i++) el().dispatchEvent(new Event('ended'))
      })
      st.ended = false // setelah sumber diganti/dikosongkan, browser mereset 'ended'
    },
    /** Event 'ended' basi: elemen sudah tidak dalam keadaan ended (mis. sumber baru dimuat). */
    async fireStaleEnded() {
      await act(async () => {
        st.ended = false
        el().dispatchEvent(new Event('ended'))
      })
    },
    async fireError(code: number) {
      await act(async () => {
        Object.defineProperty(el(), 'error', { configurable: true, get: () => ({ code }) })
        el().dispatchEvent(new Event('error'))
        Object.defineProperty(el(), 'error', { configurable: true, get: () => null })
      })
    },
    async fireTimeUpdate(seconds: number) {
      await act(async () => {
        st.currentTime = seconds
        el().dispatchEvent(new Event('timeupdate'))
      })
    },
    async fireAudible() {
      await act(async () => void el().dispatchEvent(new Event('playing')))
    },
  }
}
