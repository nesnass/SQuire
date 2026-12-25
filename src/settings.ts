import { ref, watch, type Ref } from 'vue'
import { host } from '@/native/lyrplay'

// Kept per device: these are about the keyboard in front of you, not the household
function flag(key: string, fallback: boolean): Ref<boolean> {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(key)
  } catch {
    // storage unavailable (private mode); the default applies
  }
  const value = ref(saved === null ? fallback : saved === '1')
  watch(value, (on) => {
    try {
      localStorage.setItem(key, on ? '1' : '0')
    } catch {
      // storage unavailable; the choice lasts until the page closes
    }
  })
  return value
}

// Can be switched off because single-key shortcuts get in the way of speech input (WCAG 2.1.4)
export const shortcutsOn = flag('squire.shortcuts', true)
export const mediaKeysOn = flag('squire.mediaKeys', false)

// Phones have no use for keyboard settings, and in LyrPlay the media controls belong to the app
export function hasKeyboard(): boolean {
  return !host.native && window.matchMedia('(hover: hover) and (pointer: fine)').matches
}
