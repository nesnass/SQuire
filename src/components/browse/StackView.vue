<script setup lang="ts">
import { computed, onBeforeUnmount, provide, ref, watch } from 'vue'
import { openLayer } from '../history'
import { anySheetOpen } from '../sheetStack'
import { useEdgeSwipe } from '../useEdgeSwipe'
import AlbumView from './AlbumView.vue'
import ArtistView from './ArtistView.vue'
import CreditsView from './CreditsView.vue'
import FavoritesFolderView from './FavoritesFolderView.vue'
import MenuView from './MenuView.vue'
import { NAV, scrollBehavior, type Route } from './nav'
import PlaylistView from './PlaylistView.vue'
import PodcastSearchView from './PodcastSearchView.vue'
import PodcastView from './PodcastView.vue'
import RadioSourcesView from './RadioSourcesView.vue'

// `active` is whether this stack's tab is showing; Back only closes levels the user can see
const props = defineProps<{ active: boolean }>()

const stack = ref<Route[]>([])
// One history layer per level, released as the level closes
const releases: (() => void)[] = []
// While a level slides in, the one under it stays visible behind it
const entering = ref(false)

function push(route: Route) {
  stack.value.push(route)
  entering.value = true
  releases.push(openLayer({ close: pop, active: () => props.active }))
}

function pop() {
  stack.value.pop()
  releases.pop()?.()
}

provide(NAV, { push, pop })

const root = ref<HTMLElement | null>(null)
const frame = ref<HTMLElement | null>(null)

const swipe = useEdgeSwipe({
  width: () => frame.value?.clientWidth ?? window.innerWidth,
  canStart: () => props.active && stack.value.length > 0 && !entering.value && !anySheetOpen(),
  back: pop,
})
// The level under the finger may close some other way mid-swipe
watch(() => stack.value.length, swipe.reset, { flush: 'sync' })
// The level underneath shows while one slides over it, either way
const uncovering = () => entering.value || swipe.offset.value !== null
// It starts a little to the left and darker, and comes into place as the top level leaves
const SHIFT = 0.25
const DIM = 0.3
const covered = computed(() => (swipe.offset.value === null ? 0 : Math.max(0, 1 - swipe.offset.value / (frame.value?.clientWidth || window.innerWidth))))
const underStyle = computed(() => (covered.value ? { transform: `translateX(${-covered.value * SHIFT * 100}%)` } : undefined))
function levelStyle(i: number) {
  if (swipe.offset.value === null) return undefined
  const top = stack.value.length - 1
  return i === top ? { transform: `translateX(${swipe.offset.value}px)` } : i === top - 1 ? underStyle.value : undefined
}

// Same as an iOS tab bar: the first tap goes back to the top level, the next scrolls it to the top
function reselect() {
  if (stack.value.length) {
    stack.value = []
    releases.splice(0).forEach((release) => release())
  } else root.value?.scrollTo({ top: 0, behavior: scrollBehavior() })
}

onBeforeUnmount(() => releases.splice(0).forEach((release) => release()))

defineExpose({ reselect, push })

function visible(i: number): boolean {
  const top = stack.value.length - 1
  return i === top || (uncovering() && i === top - 1)
}

function routeId(route: Route) {
  if (route.kind === 'album') return route.album.id
  if (route.kind === 'playlist') return route.playlist.id
  if (route.kind === 'podcast') return route.show.id
  if (route.kind === 'podcastSearch' || route.kind === 'radioSources') return ''
  if (route.kind === 'menu') return `${route.menu}:${route.itemId ?? ''}:${route.search ?? ''}`
  return route.id
}
</script>

<template>
  <!-- Every level stays mounted with its own scroller, so going back keeps the scroll position.
       Hidden levels use a class, not v-show, which TransitionGroup would animate.
       Clipped rather than hidden: views focus their heading while still off to the side, and focus would
       scroll an overflow-hidden box sideways mid-slide -->
  <div ref="frame" class="relative isolate h-full overflow-clip">
    <div
      ref="root"
      data-scroller
      :data-covered="uncovering() ? '' : undefined"
      class="absolute inset-0 overflow-y-auto"
      :class="{ hidden: stack.length && !(uncovering() && stack.length === 1) }"
      :style="stack.length === 1 ? underStyle : undefined"
    >
      <slot />
    </div>
    <TransitionGroup
      enter-from-class="translate-x-full"
      leave-to-class="translate-x-full"
      enter-active-class="transition-transform duration-200 ease-out motion-reduce:transition-none"
      leave-active-class="transition-transform duration-200 ease-in motion-reduce:transition-none"
      @after-enter="entering = false"
      @enter-cancelled="entering = false"
    >
      <div
        v-for="(route, i) in stack"
        :key="`${i}:${route.kind}:${routeId(route)}`"
        data-scroller
        class="absolute inset-0 overflow-y-auto bg-neutral-950 shadow-2xl"
        :class="{ hidden: !visible(i), 'z-10': swipe.offset.value !== null && i === stack.length - 1 }"
        :style="levelStyle(i)"
      >
        <AlbumView v-if="route.kind === 'album'" :album="route.album" />
        <ArtistView v-else-if="route.kind === 'artist'" :id="route.id" :name="route.name" />
        <CreditsView v-else-if="route.kind === 'credits'" :id="route.id" :name="route.name" :role="route.role" />
        <PlaylistView v-else-if="route.kind === 'playlist'" :playlist="route.playlist" />
        <FavoritesFolderView v-else-if="route.kind === 'favorites'" :id="route.id" :name="route.name" />
        <PodcastView v-else-if="route.kind === 'podcast'" :show="route.show" />
        <PodcastSearchView v-else-if="route.kind === 'podcastSearch'" />
        <RadioSourcesView v-else-if="route.kind === 'radioSources'" />
        <MenuView v-else :menu="route.menu" :title="route.title" :item-id="route.itemId" :search="route.search" />
      </div>
    </TransitionGroup>
    <div v-if="covered" class="pointer-events-none absolute inset-0 z-5 bg-black" :style="{ opacity: covered * DIM }" aria-hidden="true" />
  </div>
</template>
