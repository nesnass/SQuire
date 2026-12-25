import { describe, expect, it } from 'vitest'
import { shortcutFor } from './shortcuts'

const press = (key: string, mods: Partial<Record<'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {}) =>
  shortcutFor({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...mods })

describe('shortcutFor', () => {
  it('leaves browser shortcuts alone', () => {
    expect(press('f', { metaKey: true })).toBeNull()
    expect(press('ArrowLeft', { altKey: true })).toBeNull()
  })
  it('needs Shift for the arrows, which scroll otherwise', () => {
    expect(press('ArrowUp')).toBeNull()
    expect(press('ArrowUp', { shiftKey: true })).toBe('volumeUp')
  })
  it('reads / and ? by character, shifted or not', () => {
    expect(press('/', { shiftKey: true })).toBe('search')
    expect(press('?', { shiftKey: true })).toBe('help')
  })
  it('works with Caps Lock on', () => {
    expect(press('Q')).toBe('queue')
    expect(press(' ')).toBe('playPause')
  })
})
