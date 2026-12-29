<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { t } from '@/i18n'
import { fetchAlbums } from '@/lms/library'
import { libraryViewId } from '@/lms/libraryView'
import { scansFinished } from '@/lms/scan'
import useFavoritesStore from '@/store/useFavoritesStore'
import Icon from '../Icon.vue'
import { settingsOpen } from '../overlays'
import AlbumTile from './AlbumTile.vue'
import FavoriteRow from './FavoriteRow.vue'
import LibrarySwitch from './LibrarySwitch.vue'
import PodcastEpisodeLists from './PodcastEpisodeLists.vue'
import { useNav } from './nav'
import { usePaged } from './usePaged'

type Shelf = 'added' | 'played' | 'random'

const RECENT = 20
// Home should fit in about two screens; the rest are one tap away
const FAVORITES_SHOWN = 8
const RECENT_KEY = 'squire.homeRecent'
const recentOptions: { id: Shelf; label: string }[] = [
  { id: 'added', label: t('home.recentlyAdded') },
  { id: 'played', label: t('home.recentlyPlayed') },
  { id: 'random', label: t('home.random') },
]

function readSavedRecent(): Shelf {
  try {
    const saved = localStorage.getItem(RECENT_KEY)
    return saved === 'played' || saved === 'random' ? saved : 'added'
  } catch {
    return 'added'
  }
}

const nav = useNav()
const favorites = useFavoritesStore()
const shownFavorites = computed(() => favorites.getters.items.value.slice(0, FAVORITES_SHOWN))
// One list per choice, so switching back shows the other straight away
const recentLists = {
  added: usePaged((start, n) => fetchAlbums(start, n, { sort: 'new' }), RECENT),
  played: usePaged((start, n) => fetchAlbums(start, n, { sort: 'recentlyplayed' }), RECENT),
  random: usePaged((start, n) => fetchAlbums(start, n, { sort: 'random' }), RECENT),
}
const recentChoice = ref<Shelf>(readSavedRecent())
const recent = () => recentLists[recentChoice.value]

// Play history moves on while listening, so it's fetched again each time it's chosen; the others keep their albums
watch(recentChoice, (choice) => {
  try {
    localStorage.setItem(RECENT_KEY, choice)
  } catch {
    // Not remembered in private browsing; the choice still applies now
  }
  if (choice === 'played' || recentLists[choice].count.value === null) recentLists[choice].reset()
})

watch([libraryViewId, scansFinished], () => Object.values(recentLists).forEach((list) => list.reset()))

onMounted(() => {
  void favorites.actions.refresh()
  recent().reset()
})
</script>

<template>
  <section class="pb-6" aria-labelledby="home-title">
    <header class="flex items-center justify-between gap-2 px-4 pt-4">
      <h1 id="home-title" class="text-3xl font-bold">{{ t('tabs.home') }}</h1>
      <div class="flex min-w-0 items-center">
        <LibrarySwitch />
        <button
          type="button"
          class="grid size-11 shrink-0 place-items-center rounded-full text-neutral-300 active:bg-neutral-800"
          :aria-label="t('settings.title')"
          @click="settingsOpen = true"
        >
          <Icon name="settings" class="size-6" />
        </button>
      </div>
    </header>

    <section aria-labelledby="home-favorites" class="pt-5">
      <div class="flex items-center justify-between pr-2 pb-2 pl-4">
        <h2 id="home-favorites" class="text-lg font-semibold">{{ t('home.favourites') }}</h2>
        <button
          v-if="favorites.getters.items.value.length > FAVORITES_SHOWN"
          type="button"
          class="min-h-11 rounded-full px-3 text-sm font-medium text-accent active:bg-neutral-900"
          :aria-label="t('home.showAllFavourites')"
          @click="nav.push({ kind: 'favorites', id: '', name: t('home.favourites') })"
        >
          {{ t('home.showAll') }}
        </button>
      </div>
      <!-- A shelf like Albums below, so both rows have the same size of cover -->
      <ul v-if="shownFavorites.length" class="flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2">
        <li v-for="f in shownFavorites" :key="f.id" class="w-36 shrink-0 snap-start"><FavoriteRow :favorite="f" tile /></li>
      </ul>
      <p v-else-if="favorites.getters.loaded.value" class="mx-4 mt-2 flex items-center gap-3 rounded-2xl bg-neutral-900 p-4 text-sm text-neutral-400">
        <Icon name="heartOutline" class="size-6 shrink-0" />
        {{ t('home.noFavourites') }}
      </p>
    </section>

    <PodcastEpisodeLists />

    <section aria-labelledby="home-recent" class="pt-6">
      <div class="flex min-h-11 items-center justify-between pr-2 pb-2 pl-4">
        <h2 id="home-recent" class="text-lg font-semibold">{{ t('home.albums') }}</h2>
        <button
          v-if="recentChoice === 'random'"
          type="button"
          class="grid size-11 place-items-center rounded-full text-accent active:bg-neutral-900"
          :aria-label="t('home.randomAgain')"
          @click="recentLists.random.reset()"
        >
          <Icon name="shuffle" class="size-5" />
        </button>
      </div>
      <div class="flex gap-2 px-4 pb-3" role="group" :aria-label="t('home.showAlbums')">
        <button
          v-for="o in recentOptions"
          :key="o.id"
          type="button"
          class="min-h-9 rounded-full border px-3 text-sm font-medium"
          :class="recentChoice === o.id ? 'border-accent text-accent' : 'border-neutral-700 text-neutral-300'"
          :aria-pressed="recentChoice === o.id"
          @click="recentChoice = o.id"
        >
          {{ o.label }}
        </button>
      </div>
      <!-- Keyed so each choice gets its own row; a shared one would keep the other list's sideways scroll -->
      <ul v-if="recent().items.value.length" :key="recentChoice" class="flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2">
        <li v-for="a in recent().items.value" :key="a.id" class="w-36 shrink-0 snap-start">
          <AlbumTile :album="a" />
        </li>
      </ul>
      <p v-else-if="recent().done.value" class="px-4 text-sm text-neutral-400">
        {{ recentChoice === 'played' ? t('home.nonePlayed') : t('home.noAlbums') }}
      </p>
    </section>
  </section>
</template>
