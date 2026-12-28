// How a finger is moving, for gestures where the page follows it

const FLICK_SPEED = 0.5 // px per ms
const FLICK_PX = 24
// Speed is judged on the last moments, so a drag that pauses before release isn't a flick
const RECENT_MS = 100

interface Point {
  x: number
  y: number
  at: number
}

export interface Drag {
  move(x: number, y: number, at: number): void
  readonly dx: number
  readonly dy: number
  // px per ms over the last moments, positive to the right and down
  speed(at: number): { x: number; y: number }
}

export function startDrag(x: number, y: number, at: number): Drag {
  let recent: Point[] = [{ x, y, at }]
  let last = recent[0]
  return {
    move(nx, ny, now) {
      last = { x: nx, y: ny, at: now }
      recent = [...recent.filter((p) => now - p.at <= RECENT_MS), last]
    },
    get dx() {
      return last.x - x
    },
    get dy() {
      return last.y - y
    },
    speed(now) {
      const from = recent.find((p) => now - p.at <= RECENT_MS)
      const ms = from ? now - from.at : 0
      return from && ms > 0 ? { x: (last.x - from.x) / ms, y: (last.y - from.y) / ms } : { x: 0, y: 0 }
    },
  }
}

// Far enough, or a quick flick the same way. Moving back before letting go calls it off
export function completes(offset: number, speed: number, distance: number): boolean {
  if (speed < -FLICK_SPEED) return false
  return offset > distance || (offset > FLICK_PX && speed > FLICK_SPEED)
}

export function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// How quickly a released page comes to rest, per ms
const SETTLE_RATE = 0.02
const SETTLED_PX = 0.5

// What is left of `distance` after `ms`, for a page let go at `speed`: a spring that slows into place without
// passing it
export function remaining(distance: number, speed: number, ms: number): number {
  let pull = speed + SETTLE_RATE * distance
  // Thrown hard enough to pass the end: it stops there instead
  if (distance * pull < 0) pull = 0
  return Math.exp(-SETTLE_RATE * ms) * (distance + pull * ms)
}

// Moves from one position to another, carrying on at the finger's speed. Returns a way to stop where it is, so a
// finger can take hold again. `done` is never called at once, so it can remove what is moving
export function settle(from: number, to: number, speed: number, step: (position: number) => void, done: () => void = () => {}): () => void {
  if (reducedMotion() || from === to) {
    step(to)
    const timer = setTimeout(done)
    return () => clearTimeout(timer)
  }
  let start: number | null = null
  let frame = requestAnimationFrame(function next(now) {
    start ??= now
    const left = remaining(from - to, speed, now - start)
    if (Math.abs(left) < SETTLED_PX) {
      step(to)
      done()
      return
    }
    step(wholePixels(to + left))
    frame = requestAnimationFrame(next)
  })
  return () => cancelAnimationFrame(frame)
}

// Between pixels the browser blurs text, which then jumps into focus as the page stops
function wholePixels(px: number): number {
  return Math.round(px * devicePixelRatio) / devicePixelRatio
}
