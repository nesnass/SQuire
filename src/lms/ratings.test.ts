import { describe, expect, it } from 'vitest'
import { nextRating, percentFromStars, starsFromPercent } from './ratings'

describe('starsFromPercent', () => {
  it('reads unrated and missing values as 0', () => {
    expect(starsFromPercent(undefined)).toBe(0)
    expect(starsFromPercent(0)).toBe(0)
    expect(starsFromPercent('')).toBe(0)
  })

  it('maps Ratings Light values to half stars', () => {
    expect(starsFromPercent(20)).toBe(1)
    expect(starsFromPercent('70')).toBe(3.5)
    expect(starsFromPercent(100)).toBe(5)
  })

  it('rounds off-grid values to the nearest half star', () => {
    expect(starsFromPercent(73)).toBe(3.5)
    expect(starsFromPercent(76)).toBe(4)
    expect(starsFromPercent(150)).toBe(5)
  })
})

describe('percentFromStars', () => {
  it('maps stars to the 0–100 scale, clamped', () => {
    expect(percentFromStars(0)).toBe(0)
    expect(percentFromStars(3)).toBe(60)
    expect(percentFromStars(3.5)).toBe(70)
    expect(percentFromStars(9)).toBe(100)
  })
})

describe('nextRating', () => {
  it('sets the tapped star, or clears when it is already the rating', () => {
    expect(nextRating(2, 4)).toBe(4)
    expect(nextRating(4, 4)).toBe(0)
  })
})
