import { describe, expect, it } from 'vitest'
import { interpolate, languageName, pluralForm, resolveLanguage } from './core'

describe('interpolate', () => {
  it('fills in values, leaving unknown names alone', () => {
    expect(interpolate('Added {count} to {playlist}', { count: 2, playlist: '{count}' })).toBe('Added 2 to {count}')
    expect(interpolate('{missing}', {})).toBe('{missing}')
  })
})

describe('pluralForm', () => {
  it('follows the language, not English', () => {
    const songs = { one: 'песня', few: 'песни', many: 'песен', other: 'песни' }
    expect([1, 3, 5, 21].map((n) => pluralForm(songs, 'ru', n))).toEqual(['песня', 'песни', 'песен', 'песня'])
  })
  it('falls back to other', () => {
    expect(pluralForm({ other: 'x' }, 'en', 1)).toBe('x')
  })
})

describe('resolveLanguage', () => {
  const available = ['en', 'nb', 'de', 'pt-br', 'zh-cn']
  it('reads codes as LMS and browsers write them', () => {
    expect(resolveLanguage('NO', available)).toBe('nb')
    expect(resolveLanguage('ZH_CN', available)).toBe('zh-cn')
    expect(resolveLanguage('de-AT', available)).toBe('de')
    expect(resolveLanguage('pt-PT', available)).toBe('pt-br')
    expect(resolveLanguage('EN', available)).toBe('en')
    expect(resolveLanguage('fi', available)).toBe('en')
  })
})

describe('languageName', () => {
  it('names a language in itself', () => {
    expect(languageName('nb')).toBe('Norsk bokmål')
  })
})
