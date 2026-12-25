<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { t } from '@/i18n'
import { coverUrl, groupByDisc, totalLength } from '@/lms/format'
import { fetchAlbumReview } from '@/lms/info'
import { fetchAlbums, fetchTracks } from '@/lms/library'
import type { Album, LibraryTrack } from '@/lms/types'
import { playlistPicker, type SheetAction } from '../overlays'
import SelectionBar from '../SelectionBar.vue'
import { useSelection } from '../useSelection'
import AboutSection from './AboutSection.vue'
import BackHeader from './BackHeader.vue'
import LoadMore from './LoadMore.vue'
import PlayBar from './PlayBar.vue'
import TrackRow from './TrackRow.vue'
import { useNav } from './nav'
import { usePaged } from './usePaged'
import { addToPlaylistAction, albumFavorite, trackUrls, usePlayActions } from './playActions'

const props = defineProps<{ album: Album }>()
// Routes from a search song carry only id and title; the rest is fetched
const album = ref<Album>(props.album)
const nav = useNav()
const { play, openActions, openTrackActions } = usePlayActions()
const heading = ref<HTMLElement | null>(null)

const tracks = usePaged((start, n) => fetchTracks(start, n, { albumId: props.album.id }), 500)
const discs = computed(() => groupByDisc(tracks.items.value))
const target = computed(() => ({ album_id: props.album.id }))
const seconds = computed(() => tracks.items.value.reduce((sum, track) => sum + (track.duration ?? 0), 0))
const meta = computed(() =>
  [album.value.year || null, tracks.count.value !== null && t('count.tracks', { count: tracks.count.value }), seconds.value > 0 && totalLength(seconds.value)]
    .filter(Boolean)
    .join(' · '),
)

// Looked up online by a plugin; left out when not found
const review = ref<string | null>(null)

onMounted(async () => {
  tracks.reset()
  heading.value?.focus({ preventScroll: true })
  fetchAlbumReview(props.album.id)
    .then((text) => (review.value = text))
    .catch(() => undefined)
  if (!album.value.artist) {
    const res = await fetchAlbums(0, 1, { albumId: props.album.id }).catch(() => null)
    if (res?.items[0]) album.value = res.items[0]
  }
})

function indexOf(track: LibraryTrack) {
  return tracks.items.value.indexOf(track)
}

const selecting = ref(false)
const { chosen, indices, toggle, clear } = useSelection(() => tracks.items.value.map((track) => String(track.id)))

function stopSelecting() {
  selecting.value = false
  clear()
}

const selectionActions = computed<SheetAction[]>(() => {
  const picked = indices.value.map((i) => tracks.items.value[i])
  const songs = { track_id: picked.map((track) => track.id).join(',') }
  return [
    { label: t('play.next'), icon: 'playNext', run: () => void play('insert', songs).then(stopSelecting) },
    { label: t('play.addToQueue'), icon: 'addToQueue', run: () => void play('add', songs).then(stopSelecting) },
    {
      label: t('playlist.addTo'),
      icon: 'playlistAdd',
      run: () => {
        const urls = picked.flatMap((track) => track.url ?? [])
        playlistPicker.value = { title: t('count.selected', { count: picked.length }), subtitle: album.value.album, urls: async () => urls }
      },
    },
  ]
})

function albumActions() {
  const { artist_id: artistId, artist = '' } = album.value
  const art = coverUrl(album.value.artwork_track_id, 96)
  const extra: SheetAction[] = [
    addToPlaylistAction({ title: album.value.album, subtitle: artist, art, urls: () => trackUrls({ albumId: props.album.id }) }),
    { label: t('album.selectSongs'), icon: 'check', run: () => (selecting.value = true) },
  ]
  if (artistId) {
    extra.push({ label: t('album.goToArtist'), icon: 'person', run: () => nav.push({ kind: 'artist', id: artistId, name: artist }) })
  }
  openActions(target.value, { title: album.value.album, subtitle: artist, art }, { extra })
}
</script>

<template>
  <article class="pb-6">
    <BackHeader :title="album.album">
      <button
        v-if="selecting"
        type="button"
        class="min-h-11 shrink-0 rounded-full px-4 font-semibold text-accent active:bg-neutral-800"
        @click="stopSelecting"
      >
        {{ t('common.done') }}
      </button>
    </BackHeader>
    <header class="px-6 pt-2 text-center">
      <img
        v-if="album.artwork_track_id"
        :src="coverUrl(album.artwork_track_id, 600)"
        alt=""
        class="mx-auto aspect-square w-full max-w-[min(100%,40dvh)] rounded-2xl bg-neutral-800 object-cover shadow-2xl"
      />
      <h1 ref="heading" tabindex="-1" class="mt-5 text-2xl font-bold outline-none">{{ album.album }}</h1>
      <button
        v-if="album.artist_id"
        type="button"
        class="mt-1 min-h-11 px-2 text-lg text-accent"
        @click="nav.push({ kind: 'artist', id: album.artist_id, name: album.artist ?? '' })"
      >
        {{ album.artist }}
      </button>
      <p class="text-sm text-neutral-400">{{ meta }}</p>
    </header>

    <PlayBar :target="target" :favorite="albumFavorite(album)" :more-label="t('album.moreOptions')" @more="albumActions" />

    <section v-for="d in discs" :key="d.disc" :aria-label="discs.length > 1 ? t('album.disc', { disc: d.disc }) : t('album.tracks')">
      <h2 v-if="discs.length > 1" class="px-4 pt-4 pb-1 text-sm font-semibold text-neutral-400">{{ t('album.disc', { disc: d.disc }) }}</h2>
      <ol>
        <li v-for="track in d.tracks" :key="track.id">
          <TrackRow
            :track="track"
            :selecting="selecting"
            :selected="chosen.has(String(track.id))"
            numbered
            :hide-artist="track.artist === album.artist"
            @play="play('load', target, { playIndex: indexOf(track) })"
            @toggle="toggle(String(track.id))"
            @more="openTrackActions(track, { withAlbum: false })"
          />
        </li>
      </ol>
    </section>
    <LoadMore :loading="tracks.loading.value" :error="tracks.error.value" :done="tracks.done.value" @more="tracks.more" />

    <SelectionBar v-if="selecting" :count="indices.length" :actions="selectionActions" @clear="clear" />

    <AboutSection v-if="review && !selecting" class="pt-6" :heading="t('album.about')" :title="album.album" :text="review" />
  </article>
</template>
