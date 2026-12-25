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
