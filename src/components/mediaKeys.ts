import { watchEffect } from 'vue'
import { artworkUrl } from '@/lms/format'
import { mediaKeysOn } from '@/settings'
import usePlayerStore from '@/store/usePlayerStore'
import { useTransport } from './useTransport'

// Browsers hand the keyboard's media keys to a page only while it plays audio, and here the sound is in another
// room. A silent loop stands in for it. Chrome ignores clips of five seconds or less
const SECONDS = 10
const RATE = 8000

export function silentWav(): Blob {
  const samples = SECONDS * RATE
  const buffer = new ArrayBuffer(44 + samples)
  const view = new DataView(buffer)
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE, true)
  view.setUint16(32, 1, true)
  view.setUint16(34, 8, true)
  text(36, 'data')
  view.setUint32(40, samples, true)
  // Unsigned 8-bit silence is the midpoint, not zero
  new Uint8Array(buffer, 44).fill(128)
  return new Blob([buffer], { type: 'audio/wav' })
}

export function useMediaKeys() {
  if (!('mediaSession' in navigator)) return
  const session = navigator.mediaSession
  const { getters, actions } = usePlayerStore()
  const transport = useTransport()
  let audio: HTMLAudioElement | null = null

  function start() {
    if (!audio) {
      audio = new Audio(URL.createObjectURL(silentWav()))
      audio.loop = true
    }
    // Refused until the page has been clicked or typed in; the listener below tries again then
    void audio.play().catch(() => undefined)
  }

  const toggle = (play: boolean) => () => {
    if (getters.isPlaying.value !== play) void actions.togglePlay()
  }
  const handlers: [MediaSessionAction, () => void][] = [
    ['play', toggle(true)],
    ['pause', toggle(false)],
    ['previoustrack', transport.previous],
    ['nexttrack', transport.next],
  ]

  watchEffect(() => {
    const on = mediaKeysOn.value
    for (const [action, handler] of handlers) session.setActionHandler(action, on ? handler : null)
    if (on && getters.isPlaying.value) start()
    else audio?.pause()
    session.playbackState = !on ? 'none' : getters.isPlaying.value ? 'playing' : 'paused'
  })
  watchEffect(() => {
    const track = getters.currentTrack.value
    const art = artworkUrl(track, 512)
    session.metadata =
      mediaKeysOn.value && track
        ? new MediaMetadata({
            title: track.title,
            artist: track.artist ?? '',
            album: track.album ?? getters.activeLabel.value,
            artwork: art ? [{ src: art, sizes: '512x512' }] : [],
          })
        : null
  })
  const retry = () => {
    if (mediaKeysOn.value && getters.isPlaying.value && audio?.paused) start()
  }
  document.addEventListener('pointerup', retry)
  document.addEventListener('keyup', retry)
}
