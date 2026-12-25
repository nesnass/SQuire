export type PluralMessage = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }
export type Message = string | PluralMessage
export type Vars = Record<string, string | number>

export function interpolate(text: string, vars: Vars): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole))
}

const rules = new Map<string, Intl.PluralRules>()

export function pluralForm(message: Message, language: string, count: string | number | undefined): string {
  if (typeof message === 'string') return message
  let rule = rules.get(language)
  if (!rule) rules.set(language, (rule = new Intl.PluralRules(language)))
  return message[rule.select(Number(count))] ?? message.other
}

export function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort()
}

// LMS says NO where browsers and this folder say nb
const ALIASES: Record<string, string> = { no: 'nb', nn: 'nb' }

// Matches codes as LMS ("ZH_CN") or a browser ("de-AT") writes them to a translation, else English
export function resolveLanguage(wanted: string, available: string[]): string {
  const code = wanted.toLowerCase().replace('_', '-')
  const base = code.split('-')[0]
  const find = (c: string) => available.find((a) => a.toLowerCase() === c)
  return (
    find(code) ??
    find(ALIASES[base] ?? base) ??
    available.find((a) => a.toLowerCase().startsWith(`${base}-`)) ??
    'en'
  )
}

// Each language in its own words, so it can be found by someone who can't read the current one
export function languageName(code: string): string {
  const name = new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1)
}
