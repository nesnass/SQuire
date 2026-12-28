import { describe, expect, it } from 'vitest'
import { completes, remaining, startDrag } from './drag'

describe('startDrag', () => {
  it('measures speed over the last moments only', () => {
    const d = startDrag(0, 0, 0)
    d.move(10, 0, 500)
    d.move(60, 0, 550)
    expect(d.dx).toBe(60)
    expect(d.speed(550).x).toBeCloseTo(1)
  })
  it('has no speed after a pause', () => {
    const d = startDrag(0, 0, 0)
    d.move(0, 80, 50)
    expect(d.speed(400)).toEqual({ x: 0, y: 0 })
  })
})

describe('completes', () => {
  it('takes distance or a flick', () => {
    expect(completes(120, 0, 100)).toBe(true)
    expect(completes(40, 0.8, 100)).toBe(true)
    expect(completes(40, 0.1, 100)).toBe(false)
  })
  it('ignores a twitch, and a drag thrown back', () => {
    expect(completes(10, 2, 100)).toBe(false)
    expect(completes(150, -0.8, 100)).toBe(false)
  })
})

describe('remaining', () => {
  const path = (distance: number, speed: number) => Array.from({ length: 60 }, (_, i) => remaining(distance, speed, i * 16))
  it('starts where it was let go, at the speed of the finger', () => {
    expect(remaining(300, -1, 0)).toBe(300)
    expect(remaining(300, -1, 1)).toBeCloseTo(299, 0)
  })
  it('comes to rest without passing the end, however hard it is thrown', () => {
    for (const speed of [-20, -1, 0, 1]) {
      const p = path(300, speed)
      expect(Math.min(...p)).toBeGreaterThanOrEqual(0)
      expect(p.at(-1)).toBeLessThan(0.5)
    }
  })
  it('works in either direction', () => {
    expect(remaining(-300, 1, 50)).toBeCloseTo(-remaining(300, -1, 50))
  })
})
