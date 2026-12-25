import { onBeforeUnmount, onMounted, ref } from 'vue'
import { host } from '@/native/lyrplay'
import { completes, reducedMotion, startDrag, type Drag } from './drag'

const EDGE_PX = 20
const SETTLE_MS = 200

// Swiping in from the left edge to go back. Only in LyrPlay: browsers have their own back swipe
export function useEdgeSwipe(opts: { width: () => number; canStart: () => boolean; back: () => void }) {
  // How far the top level has been pulled; null while nothing is being pulled
  const offset = ref<number | null>(null)
  const settling = ref(false)
  let drag: Drag | null = null
  let claimed = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function reset() {
    clearTimeout(timer)
    drag = null
    claimed = false
    settling.value = false
    offset.value = null
  }

  function springBack() {
    drag = null
    claimed = false
    if (!offset.value) return reset()
    settling.value = true
    offset.value = 0
    timer = setTimeout(reset, SETTLE_MS)
  }

  function onStart(event: TouchEvent) {
    // A second finger is a pinch
    if (event.touches.length > 1) return springBack()
    const touch = event.touches[0]
    if (touch.clientX > EDGE_PX || !opts.canStart()) return
    reset()
    drag = startDrag(touch.clientX, touch.clientY, event.timeStamp)
  }

  function onMove(event: TouchEvent) {
    if (!drag) return
    const touch = event.touches[0]
    drag.move(touch.clientX, touch.clientY, event.timeStamp)
    if (!claimed) {
      // Decided on the first movement, the last moment at which scrolling can still be prevented
      if (drag.dx <= Math.abs(drag.dy)) return void (drag = null)
      claimed = true
    }
    event.preventDefault()
    if (!reducedMotion()) offset.value = Math.max(0, drag.dx)
  }

  function onEnd(event: TouchEvent) {
    if (!drag || !claimed) return void (drag = null)
    if (!completes(drag.dx, drag.speed(event.timeStamp).x, opts.width() / 3)) return springBack()
    // Closed from where the finger left it; the level's own leave transition carries on from there
    opts.back()
    reset()
  }

  if (host.native) {
    onMounted(() => {
      document.addEventListener('touchstart', onStart, { passive: true })
      document.addEventListener('touchmove', onMove, { passive: false })
      document.addEventListener('touchend', onEnd)
      // The app taking the touch for its own back swipe arrives as a cancel
      document.addEventListener('touchcancel', springBack)
    })
    onBeforeUnmount(() => {
      reset()
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', springBack)
    })
  }

  return { offset, settling, reset }
}
