import { ref, shallowRef } from 'vue'

// Now playing opens out of the mini player, as one card: these are the two ends of that, shared by both components

// The finger pulling the mini player up. The sheet follows it, then opens or drops back once it is let go
export interface Lift {
  up: number
  released?: { open: boolean; speed: number }
}

export const lift = shallowRef<Lift | null>(null)
export const miniBar = ref<HTMLElement | null>(null)
export const miniCover = ref<HTMLElement | null>(null)
// While the cover is on its way between the two, neither shows its own
export const coverInFlight = ref(false)
