import en from './en.json'
import { interpolate, languageName, pluralForm, resolveLanguage, type Message, type Vars } from './core'
import { lmsQuery } from '@/lms/client'

export type MessageKey = keyof typeof en
type Catalogue = Partial<Record<MessageKey, Message>>

// Every other file in this folder is a language; adding one needs no change here
const loaders = import.meta.glob<Catalogue>(['./*.json', '!./en.json'], { import: 'default' })
const codeOf = (path: string) => path.slice(2, -'.json'.length)
export const languages: string[] = ['en', ...Object.keys(loaders).map(codeOf)]

const CHOICE_KEY = 'squire.language'
const SERVER_KEY = 'squire.serverLanguage'
// Only the first visit waits for the server; later ones start with what it said last time
const SERVER_WAIT_MS = 1500

let current = 'en'
let catalogue: Catalogue = en

export function t(key: MessageKey, vars: Vars = {}): string {
  const translated = catalogue[key]
  const message: Message = translated ?? en[key]
  // Untranslated text keeps English plural rules
  return interpolate(pluralForm(message, translated === undefined ? 'en' : current, vars.count), vars)
}

export function currentLanguage(): string {
  return current
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // storage unavailable (private mode); the language is worked out again next time
  }
}

// Null follows the server
export function chosenLanguage(): string | null {
  const saved = read(CHOICE_KEY)
  return saved && languages.includes(saved) ? saved : null
}

// Labels are read as components are set up, so a new language starts with a reload
export function chooseLanguage(code: string | null) {
  write(CHOICE_KEY, code)
  location.reload()
}

export function serverLanguage(): string {
  return resolveLanguage(read(SERVER_KEY) ?? navigator.language, languages)
}

// `pref language` is refused outside the server's own network; serverstatus answers everywhere
async function fetchServerLanguage(signal?: AbortSignal): Promise<string | null> {
  const res = await lmsQuery<{ language?: string }>('', ['serverstatus', 0, 0, 'prefs:language'], signal)
  if (res.language) write(SERVER_KEY, res.language)
  return res.language ?? null
}

export async function loadLanguage(): Promise<void> {
  let code = chosenLanguage()
  if (!code) {
    if (read(SERVER_KEY) === null) await fetchServerLanguage(AbortSignal.timeout(SERVER_WAIT_MS)).catch(() => null)
    else void fetchServerLanguage().catch(() => null)
    code = serverLanguage()
  }
  const load = loaders[`./${code}.json`]
  if (load) {
    try {
      catalogue = await load()
      current = code
    } catch {
      // Not fetched (offline); English is always here
    }
  }
  document.documentElement.lang = current
}

export { languageName }
