export type Shortcut = 'playPause' | 'previous' | 'next' | 'volumeDown' | 'volumeUp' | 'search' | 'queue' | 'cover' | 'help'

type KeyPress = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>

const SHIFTED: Record<string, Shortcut> = {
  ArrowLeft: 'previous',
  ArrowRight: 'next',
  ArrowDown: 'volumeDown',
  ArrowUp: 'volumeUp',
}

export function shortcutFor(e: KeyPress): Shortcut | null {
  // Those belong to the browser and the operating system
  if (e.ctrlKey || e.metaKey || e.altKey) return null
  if (e.shiftKey && SHIFTED[e.key]) return SHIFTED[e.key]
  // Matched by the character typed, since where / and ? sit depends on the keyboard
  if (e.key === '/') return 'search'
  if (e.key === '?') return 'help'
  if (e.shiftKey) return null
  if (e.key === ' ') return 'playPause'
  if (e.key.toLowerCase() === 'q') return 'queue'
  return e.key.toLowerCase() === 'f' ? 'cover' : null
}

// Typing goes to the field, and Space on a focused control presses that control
export function takesKey(target: EventTarget | null, shortcut: Shortcut): boolean {
  if (!(target instanceof Element)) return false
  if (target.closest('input, textarea, select, [contenteditable]')) return true
  return shortcut === 'playPause' && Boolean(target.closest('button, a, [role="button"], [role="checkbox"], [role="switch"]'))
}
