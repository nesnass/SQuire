import { describe, expect, it } from 'vitest'
import { completes, startDrag } from './drag'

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
