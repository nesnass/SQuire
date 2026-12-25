import { ref, watch } from 'vue'

export type ThemeChoice = 'dark' | 'paper' | 'auto'

// index.html reads the same key to set the theme before the first paint
const KEY = 'squire.theme'
const LIGHT = '(prefers-color-scheme: light)'

function readSaved(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'paper' || saved === 'auto' ? saved : 'dark'
  } catch {
    return 'dark'
  }
}

export const themeChoice = ref<ThemeChoice>(readSaved())

export function installTheme() {
  const device = window.matchMedia(LIGHT)
  function apply() {
    const paper = themeChoice.value === 'paper' || (themeChoice.value === 'auto' && device.matches)
    if (paper) document.documentElement.dataset.theme = 'paper'
    else delete document.documentElement.dataset.theme
    // The browser's own bars take the page colour
    const page = getComputedStyle(document.body).backgroundColor
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page)
  }
  device.addEventListener('change', apply)
  watch(themeChoice, (choice) => {
    try {
      localStorage.setItem(KEY, choice)
    } catch {
      // storage unavailable; the choice lasts until the page closes
    }
    apply()
  })
  apply()
}
