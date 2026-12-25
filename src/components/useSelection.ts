import { computed, ref, watch } from 'vue'

// Rows ticked in a list, held by key so they stay ticked as the list moves around them
export function useSelection(keys: () => string[]) {
  const chosen = ref(new Set<string>())
  // Read against the list as it is now: a row removed elsewhere is no longer selected
  const indices = computed(() => keys().flatMap((key, i) => (chosen.value.has(key) ? [i] : [])))

  watch(keys, (now) => {
    const present = new Set(now)
    if ([...chosen.value].some((key) => !present.has(key))) chosen.value = new Set([...chosen.value].filter((k) => present.has(k)))
  })

  function toggle(key: string) {
    const next = new Set(chosen.value)
    if (!next.delete(key)) next.add(key)
    chosen.value = next
  }
  function clear() {
    chosen.value = new Set()
  }

  return { chosen, indices, toggle, clear }
}
