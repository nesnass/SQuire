import { computed, ref } from 'vue'
import { createStore } from './dev-store'
import { hasRatingsLight, percentFromStars, setRating, starsFromPercent } from '@/lms/ratings'

// Longer than a slow poll, so the server's copy has caught up by the time this expires
const PENDING_MS = 10_000

// Star ratings appear only when the Ratings Light plugin is installed on the server
function useRatingsStore() {
  const available = ref(false)
  // Ratings set here, shown until the server's own copy of the track catches up
  const pending = ref<Record<number, number>>({})

  // A later tap on the same track replaces the entry, so only the entry this rating made is removed
  function forget(trackId: number, percent: number) {
    if (pending.value[trackId] !== percent) return
    const { [trackId]: _, ...rest } = pending.value
    pending.value = rest
  }

  async function detect() {
    available.value = await hasRatingsLight().catch(() => false)
  }

  const getters = {
    available: computed(() => available.value),
    starsOf: (trackId: number, serverPercent: number | string | undefined): number =>
      starsFromPercent(pending.value[trackId] ?? serverPercent),
  }

  const actions = {
    detect,
    async rate(playerId: string, trackId: number, stars: number) {
      const percent = percentFromStars(stars)
      pending.value = { ...pending.value, [trackId]: percent }
      try {
        await setRating(playerId, trackId, percent)
      } catch (e) {
        forget(trackId, percent)
        throw e
      }
      setTimeout(() => forget(trackId, percent), PENDING_MS)
    },
  }

  return { getters, actions }
}

export default createStore('ratings', useRatingsStore)
