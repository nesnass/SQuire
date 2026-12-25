import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { placeholders, type Message } from './core'

// Checks every language file here, so a translation can be reviewed without reading the language.
// If one of these fails on your pull request, the message names the entry to look at
// Read from disk: Vitest caches import.meta.glob's file list, so a new language would go unchecked
const folder = new URL('.', import.meta.url)
const read = (file: string) => readFileSync(new URL(file, folder), 'utf8')
const english = JSON.parse(read('en.json')) as Record<string, Message>
const forms = (m: Message): Record<string, string> => (typeof m === 'string' ? { text: m } : m)

describe.each(readdirSync(folder).filter((file) => file.endsWith('.json')))('%s', (file) => {
  const raw = read(file)

  it('is named after a language code', () => {
    expect(() => new Intl.Locale(file.replace('.json', '')), `${file} should be named like "fr.json" or "pt-br.json"`).not.toThrow()
  })

  it('is valid JSON', () => {
    expect(() => JSON.parse(raw), 'look for a missing or extra comma or quote').not.toThrow()
  })

  it('has only entries that English has, filled in', () => {
    const entries = Object.entries(JSON.parse(raw) as Record<string, Message>)
    const problems = entries.flatMap(([key, message]) => {
      if (!(key in english)) return [`"${key}" isn't in en.json`]
      return Object.values(forms(message)).every((text) => typeof text === 'string' && text.trim())
        ? []
        : [`"${key}" is empty: translate it or remove the line`]
    })
    expect(problems).toEqual([])
  })

  it('keeps the {placeholders} English has', () => {
    const entries = Object.entries(JSON.parse(raw) as Record<string, Message>).filter(([key]) => key in english)
    const problems = entries.flatMap(([key, message]) => {
      const wanted = placeholders(forms(english[key]).other ?? forms(english[key]).text)
      return Object.entries(forms(message)).flatMap(([form, text]) => {
        const found = placeholders(text)
        const extra = found.filter((p) => !wanted.includes(p))
        // "one song" needs no number, so only {count} may be left out, and only of a plural
        const missing = wanted.filter((p) => !found.includes(p) && !(p === 'count' && form !== 'text'))
        return [...extra.map((p) => `"${key}" has {${p}}, which English doesn't`), ...missing.map((p) => `"${key}" is missing {${p}}`)]
      })
    })
    expect(problems).toEqual([])
  })

  it('has the plural forms the language uses', () => {
    const allowed = new Intl.PluralRules(file.replace('.json', '')).resolvedOptions().pluralCategories
    const entries = Object.entries(JSON.parse(raw) as Record<string, Message>).filter(([key]) => key in english)
    const problems = entries.flatMap(([key, message]) => {
      const plural = typeof english[key] !== 'string'
      if (plural !== (typeof message !== 'string')) return [`"${key}" should ${plural ? 'have forms, as in en.json' : 'be plain text'}`]
      if (typeof message === 'string') return []
      const extra = Object.keys(message).filter((f) => !(allowed as string[]).includes(f))
      return [...('other' in message ? [] : [`"${key}" needs an "other" form`]), ...extra.map((f) => `"${key}" has "${f}"; use ${allowed.join(', ')}`)]
    })
    expect(problems).toEqual([])
  })
})
