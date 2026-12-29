import { describe, expect, it } from 'vitest'
import { currentLine, parseLyrics } from './lyrics'

describe('parseLyrics', () => {
  it('reads timed lines, with or without a space, and drops tags about the file', () => {
    expect(parseLyrics('[ar:Someone]\n[00:10.46] One\r\n[01:02]Two\n[01:05.5]')).toEqual([
      { at: 10.46, text: 'One' },
      { at: 62, text: 'Two' },
      { at: 65.5, text: '' },
    ])
  })
  it('puts a repeated line in each of its places', () => {
    expect(parseLyrics('[00:10.00][00:30.00]Chorus\n[00:20.00]Verse').map((l) => l.text)).toEqual(['Chorus', 'Verse', 'Chorus'])
  })
  it('keeps plain lyrics as they are, blank lines too', () => {
    expect(parseLyrics('One\n\nTwo')).toEqual([
      { at: null, text: 'One' },
      { at: null, text: '' },
      { at: null, text: 'Two' },
    ])
  })
})

describe('currentLine', () => {
  const lines = parseLyrics('[00:10.00]One\n[00:20.00]Two')
  it('is the last line that has started', () => {
    expect([5, 10, 19.9, 20, 300].map((s) => currentLine(lines, s))).toEqual([-1, 0, 0, 1, 1])
  })
  it('is none without timings', () => {
    expect(currentLine(parseLyrics('One\nTwo'), 30)).toBe(-1)
  })
})
