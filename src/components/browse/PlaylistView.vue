<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { t } from '@/i18n'
import { coverUrl, totalLength } from '@/lms/format'
import {
  deletePlaylist,
  fetchPlaylists,
  fetchPlaylistTracks,
  findPlaylistDuplicates,
  movePlaylistTrack,
  removeFromPlaylist,
  renamePlaylist,
} from '@/lms/library'
import { occurrenceKeys } from '@/lms/queue'
import type { LibraryTrack, Playlist } from '@/lms/types'
import useFavoritesStore from '@/store/useFavoritesStore'
import Icon from '../Icon.vue'
import { confirmSheet, namePrompt, playlistPicker, playlistsVersion, showToast, type SheetAction } from '../overlays'
import SelectionBar from '../SelectionBar.vue'
import { useSelection } from '../useSelection'
import BackHeader from './BackHeader.vue'
import EditableTrackList, { type EditableRow } from './EditableTrackList.vue'
import LoadMore from './LoadMore.vue'
import PlayBar from './PlayBar.vue'
import TrackRow from './TrackRow.vue'
import { useNav } from './nav'
import { usePaged } from './usePaged'
import { playlistFavorite, usePlayActions } from './playActions'

const props = defineProps<{ playlist: Playlist }>()
const nav = useNav()
const favorites = useFavoritesStore()
const { play, openActions, openTrackActions } = usePlayActions()
const heading = ref<HTMLElement | null>(null)
// Rename changes the name and file url, so the route's copy is only the starting point
const info = ref<Playlist>(props.playlist)
const editing = ref(false)

const tracks = usePaged((start, n) => fetchPlaylistTracks(start, n, props.playlist.id), 200)
const target = computed(() => ({ playlist_id: props.playlist.id }))
const favorite = computed(() => playlistFavorite(info.value))
const seconds = computed(() => tracks.items.value.reduce((sum, track) => sum + (track.duration ?? 0), 0))

// Playlists have no artwork of their own; the first four distinct covers stand in
const mosaic = computed(() => {
  const ids = [...new Set(tracks.items.value.map((track) => track.artwork_track_id).filter(Boolean))] as string[]
  return ids.length >= 4 ? ids.slice(0, 4) : ids.slice(0, 1)
})

// Edits here bump the shared version too; this page already shows them, so it skips its own bump
let ownVersion = -1
watch(playlistsVersion, (v) => {
  if (v !== ownVersion) tracks.reset()
})
function notifyChanged() {
  ownVersion = ++playlistsVersion.value
}

// Edits run one at a time so LMS applies them in the order they were made
let pending = Promise.resolve()
function edit(change: (items: LibraryTrack[]) => LibraryTrack[], command: () => Promise<void>) {
  tracks.items.value = change([...tracks.items.value])
  pending = pending
    .then(command)
    .then(notifyChanged)
    .catch(() => {
      showToast(t('playlist.couldntUpdate'))
      tracks.reset()
    })
}

// A song can be in a playlist twice, so its id alone can't key a row
const rowKeys = computed(() => occurrenceKeys(tracks.items.value.map((track) => track.id)))

const editRows = computed<EditableRow[]>(() => {
  return tracks.items.value.map((track, i) => ({
    key: rowKeys.value[i],
    title: track.title,
    subtitle: track.artist,
    art: coverUrl(track.artwork_track_id, 96),
  }))
})

function remove(...rows: number[]) {
  // Last first, so each removal leaves the positions still to go unchanged
  const last = rows.sort((a, b) => b - a)
  edit(
    (items) => {
      last.forEach((i) => items.splice(i, 1))
      if (tracks.count.value !== null) tracks.count.value -= last.length
      return items
    },
    async () => {
      for (const i of last) await removeFromPlaylist(props.playlist.id, i)
    },
  )
}

const { chosen, indices, toggle, clear } = useSelection(() => rowKeys.value)

function stopEditing() {
  editing.value = false
  clear()
}

const selectionActions = computed<SheetAction[]>(() => {
  const picked = indices.value.map((i) => tracks.items.value[i])
  const actions: SheetAction[] = []
  // Streams kept in a playlist have negative ids, which LMS can't queue by
  if (picked.every((track) => track.id > 0)) {
    const target = { track_id: picked.map((track) => track.id).join(',') }
    actions.push({ label: t('play.addToQueue'), icon: 'addToQueue', run: () => void play('add', target).then(clear) })
  }
  return [
    ...actions,
    {
      label: t('playlist.addTo'),
      icon: 'playlistAdd',
      run: () => {
        const urls = picked.flatMap((track) => track.url ?? [])
        playlistPicker.value = { title: t('count.selected', { count: picked.length }), urls: async () => urls }
      },
    },
    {
      label: t('select.remove'),
      icon: 'delete',
      danger: true,
      run: () => {
        remove(...indices.value)
        clear()
      },
    },
  ]
})

function move(from: number, to: number) {
  edit(
    (items) => {
      items.splice(to, 0, ...items.splice(from, 1))
      return items
    },
    () => movePlaylistTrack(props.playlist.id, from, to),
  )
}

function trackActions(track: LibraryTrack, index: number) {
  const last = tracks.items.value.length - 1
  const extra: SheetAction[] = []
  if (index > 0) extra.push({ label: t('playlist.moveUp'), icon: 'arrowUp', run: () => move(index, index - 1) })
  if (index < last) extra.push({ label: t('playlist.moveDown'), icon: 'arrowDown', run: () => move(index, index + 1) })
  extra.push({ label: t('playlist.removeSong'), icon: 'remove', danger: true, run: () => remove(index) })
  openTrackActions(track, { extra })
}

function rename() {
  namePrompt.value = {
    title: t('playlist.rename'),
    label: t('common.name'),
    initial: info.value.playlist,
    confirmLabel: t('playlist.renameConfirm'),
    submit: async (name) => {
      if (name === info.value.playlist) return null
      if (!(await renamePlaylist(props.playlist.id, name))) return t('playlist.nameTaken')
      const fresh = (await fetchPlaylists(0, 500)).items.find((p) => p.id === props.playlist.id)
      info.value = fresh ?? { ...info.value, playlist: name }
      notifyChanged()
      showToast(t('playlist.renamed', { name }))
      return null
    },
  }
}

async function removeDuplicates() {
  const id = props.playlist.id
  let repeats: number[]
  try {
    await pending
    repeats = await findPlaylistDuplicates(id)
  } catch {
    showToast(t('common.noServer'))
    return
  }
  if (!repeats.length) return showToast(t('playlist.noDuplicates'))

  const vars = { count: repeats.length }
  confirmSheet.value = {
    title: t('playlist.removeDuplicatesTitle', vars),
    message: t('playlist.removeDuplicatesMessage'),
    confirmLabel: t('playlist.removeDuplicatesConfirm', vars),
    run: async () => {
      try {
        // Looked up again: deleting by position from a stale list would remove the wrong songs
        for (const index of await findPlaylistDuplicates(id)) await removeFromPlaylist(id, index)
        showToast(t('playlist.removedDuplicates', vars))
      } finally {
        // Reloads this page and the playlist lists, even after a partial removal
        playlistsVersion.value++
      }
    },
  }
}

function confirmDelete() {
  const name = info.value.playlist
  confirmSheet.value = {
    title: t('playlist.deleteTitle', { name }),
    message: t('playlist.deleteMessage'),
    confirmLabel: t('playlist.delete'),
    run: async () => {
      const fav = favorite.value
      if (fav && favorites.getters.isFavorite(fav.url)) await favorites.actions.remove(fav.url)
      await deletePlaylist(props.playlist.id)
      notifyChanged()
      showToast(t('playlist.deleted', { name }))
      nav.pop()
    },
  }
}

function playlistActions() {
  openActions(
    target.value,
    { title: info.value.playlist, subtitle: t('playlist.label') },
    {
      favorite: favorite.value,
      extra: [
        { label: t('playlist.editSongs'), icon: 'edit', run: () => (editing.value = true) },
        { label: t('playlist.rename'), icon: 'edit', run: rename },
        { label: t('playlist.removeDuplicates'), icon: 'remove', run: removeDuplicates },
        { label: t('playlist.delete'), icon: 'delete', danger: true, run: confirmDelete },
      ],
    },
  )
}

onMounted(() => {
  tracks.reset()
  heading.value?.focus({ preventScroll: true })
})
</script>

<template>
  <article class="pb-6">
    <BackHeader :title="info.playlist">
      <button
        v-if="tracks.items.value.length"
        type="button"
        class="min-h-11 shrink-0 rounded-full px-4 font-semibold active:bg-neutral-800"
        :class="editing ? 'text-accent' : 'text-neutral-300'"
        :aria-pressed="editing"
        @click="editing ? stopEditing() : (editing = true)"
      >
        {{ editing ? t('common.done') : t('common.edit') }}
      </button>
    </BackHeader>
    <header class="px-6 pt-2 text-center">
      <div
        class="mx-auto grid aspect-square w-full max-w-[min(100%,32dvh)] overflow-hidden rounded-2xl bg-neutral-800 shadow-2xl"
        :class="mosaic.length === 4 ? 'grid-cols-2' : ''"
        aria-hidden="true"
      >
        <img v-for="id in mosaic" :key="id" :src="coverUrl(id, 300)" alt="" class="size-full object-cover" />
        <Icon v-if="!mosaic.length" name="queue" class="m-auto size-1/3 text-neutral-600" />
      </div>
      <h1 ref="heading" tabindex="-1" class="mt-5 text-2xl font-bold outline-none">{{ info.playlist }}</h1>
      <p v-if="tracks.count.value !== null" class="mt-1 text-sm text-neutral-400">
        {{ t('playlist.label') }} · {{ t('count.tracks', { count: tracks.count.value }) }}<template v-if="seconds > 0"> · {{ totalLength(seconds) }}</template>
      </p>
    </header>

    <PlayBar
      v-if="!editing"
      :target="target"
      :favorite="favorite"
      :more-label="t('playlist.moreOptions')"
      @more="playlistActions"
    />
    <div v-else class="h-5" />

    <EditableTrackList v-if="editing" :tracks="editRows" :selected="chosen" @remove="(i) => remove(i)" @move="move" @toggle="toggle" />
    <ol v-else>
      <li v-for="(track, i) in tracks.items.value" :key="rowKeys[i]">
        <TrackRow :track="track" @play="play('load', target, { playIndex: i })" @more="trackActions(track, i)" />
      </li>
    </ol>
    <p v-if="tracks.done.value && !tracks.items.value.length" class="px-4 py-10 text-center text-neutral-400">
      {{ t('playlist.empty') }}
    </p>
    <LoadMore :loading="tracks.loading.value" :error="tracks.error.value" :done="tracks.done.value" @more="tracks.more" />
    <SelectionBar v-if="editing" :count="indices.length" :actions="selectionActions" @clear="clear" />
  </article>
</template>
