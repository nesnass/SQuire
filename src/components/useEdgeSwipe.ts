import { onBeforeUnmount, onMounted, ref } from 'vue'
import { host } from '@/native/lyrplay'
import { completes, reducedMotion, settle, startDrag, type Drag } from './drag'

const EDGE_PX = 20

// Swiping in from the left edge to go back. Only in LyrPlay: browsers have their own back swipe
export function useEdgeSwipe(opts: { width: () => number; canStart: () => boolean; back: () => void }) {
  // How far the top level has been pulled; null while nothing is being pulled
  const offset = ref<number | null>(null)
  let drag: Drag | null = null
  let claimed = false
  let leaving = false
  let stop = () => {}

  function reset() {
    stop()
    drag = null
    claimed = false
    leaving = false
    offset.value = null
  }

  function release(to: number, speed: number, done: () => void) {
    drag = null
    claimed = false
    stop()
    stop = settle(offset.value ?? 0, to, speed, (x) => (offset.value = x), done)
  }

  function springBack() {
    // Already let go, and on its way
    if (!drag) return
    if (offset.value === null) return reset()
    release(0, 0, reset)
  }

  function goBack() {
    opts.back()
    reset()
  }

  function onStart(event: TouchEvent) {
    // A second finger is a pinch
    if (event.touches.length > 1) return springBack()
    const touch = event.touches[0]
    // Swiping again before the last one has finished: that one is done
    if (leaving) goBack()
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
    const speed = drag.speed(event.timeStamp).x
    const back = completes(drag.dx, speed, opts.width() / 3)
    if (offset.value === null) return back ? goBack() : reset()
    if (!back) return release(0, speed, reset)
    leaving = true
    release(opts.width(), speed, goBack)
  }

  if (host.native) {
    onMounted(() => {
      document.addEventListener('touchstart', onStart, { passive: true })
      document.addEventListener('touchmove', onMove, { passive: false })
      document.addEventListener('touchend', onEnd)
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

  return { offset, reset }
}
