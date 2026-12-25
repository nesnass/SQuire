<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { t } from '@/i18n'
import usePlayerStore from '@/store/usePlayerStore'
import { artworkUrl, formatTime } from '@/lms/format'
import { fetchPlaylists, saveQueueAsPlaylist } from '@/lms/library'
import { occurrenceKeys } from '@/lms/queue'
import { canContinueQueue, fetchQueueEndChoices, setQueueEnd, type QueueEndChoice } from '@/lms/queueEnd'
import BottomSheet from './BottomSheet.vue'
import EditableTrackList, { type EditableRow } from './browse/EditableTrackList.vue'
import LoadMore from './browse/LoadMore.vue'
import Icon from './Icon.vue'
import { actionSheet, confirmSheet, namePrompt, playlistPicker, playlistsVersion, showToast, type SheetAction } from './overlays'
import PlayingBars from './PlayingBars.vue'
import SelectionBar from './SelectionBar.vue'
import { useSelection } from './useSelection'

const emit = defineEmits<{ close: [] }>()
const { getters, actions } = usePlayerStore()
const list = ref<HTMLOListElement | null>(null)
const editing = ref(false)

const queue = getters.queue
const total = getters.queueTotal
const keys = computed(() => occurrenceKeys(queue.value.map((t) => t.id)))
const editRows = computed<EditableRow[]>(() =>
  queue.value.map((t, i) => ({ key: keys.value[i], title: t.title, subtitle: t.artist, art: artworkUrl(t, 96) })),
)

function saveQueue() {
  const playerId = getters.activeId.value
  if (!playerId) return
  namePrompt.value = {
    title: t('queue.saveTitle'),
    label: t('playlist.name'),
    confirmLabel: t('common.save'),
    submit: async (name) => {
      // `playlist save` replaces a same-named playlist without asking
      const taken = (await fetchPlaylists(0, 500)).items.some((p) => p.playlist.toLowerCase() === name.toLowerCase())
      if (taken) return t('playlist.nameTaken')
      await saveQueueAsPlaylist(playerId, name)
      playlistsVersion.value++
      showToast(t('queue.saved', { name }))
      return null
    },
  }
}

function confirmClear() {
  const room = getters.activeLabel.value
  confirmSheet.value = {
    title: t('queue.clearTitle', { room }),
    message: t('queue.clearMessage'),
    confirmLabel: t('queue.clear'),
    run: async () => {
      editing.value = false
      await actions.clearQueue()
    },
  }
}

// Needs LMS's Don't Stop The Music plugin; the option is left out without it
const canContinue = ref(false)

async function openQueueEnd() {
  const room = getters.activeLabel.value
  const ids = getters.activeRoom.value?.members.map((m) => m.id) ?? []
  const playerId = getters.activeId.value
  if (!playerId) return
  let choices: QueueEndChoice[]
  try {
    choices = await fetchQueueEndChoices(playerId)
  } catch {
    showToast(t('common.noServer'))
    return
  }
  // LMS calls stopping "Disabled", which says little here
  const label = (c: QueueEndChoice) => (c.value === 0 ? t('queue.stop') : c.label)
  actionSheet.value = {
    title: t('queue.whenItEndsTitle'),
    subtitle: t('queue.whenItEndsHint', { room }),
    actions: choices.map((c) => ({
      label: label(c),
      selected: c.selected,
      run: () =>
        void setQueueEnd(ids, c.value)
          .then(() => showToast(c.value === 0 ? t('queue.willStop', { room }) : t('queue.keepPlaying', { room, choice: c.label })))
          .catch(() => showToast(t('common.noServer'))),
    })),
  }
}

function openMore() {
  actionSheet.value = {
    title: t('queue.title'),
    subtitle: t('queue.tracksOn', { count: total.value, room: getters.activeLabel.value }),
    actions: [
      ...(canContinue.value ? [{ label: t('queue.whenItEnds'), icon: 'repeat', run: () => void openQueueEnd() } as const] : []),
      { label: t('queue.save'), icon: 'save', run: saveQueue },
      { label: t('queue.clear'), icon: 'delete', danger: true, run: confirmClear },
    ],
  }
}

const { chosen, indices, toggle, clear } = useSelection(() => keys.value)

function stopEditing() {
  editing.value = false
  clear()
}

const selectionActions = computed<SheetAction[]>(() => [
  {
    label: t('play.next'),
    icon: 'playNext',
    run: () => {
      report(actions.playNextInQueue(indices.value))
      clear()
    },
  },
  {
    label: t('playlist.addTo'),
    icon: 'playlistAdd',
    run: () => {
      const urls = indices.value.flatMap((i) => queue.value[i].url ?? [])
      playlistPicker.value = { title: t('count.selected', { count: indices.value.length }), urls: async () => urls }
    },
  },
  {
    label: t('select.remove'),
    icon: 'delete',
    danger: true,
    run: () => {
      report(actions.removeFromQueue(indices.value))
      clear()
    },
  },
])

function report(edit: Promise<void>) {
  edit.catch(() => showToast(t('queue.couldntUpdate')))
}

onMounted(async () => {
  void canContinueQueue().then((can) => (canContinue.value = can))
  await nextTick()
  list.value?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
})
</script>

<template>
  <BottomSheet :label="t('queue.title')" @close="emit('close')">
    <template #header>
      <div class="flex items-center gap-1 pt-3 pr-3 pb-2 pl-5">
        <h2 class="flex-1 text-lg font-semibold">
          {{ t('queue.title') }} <span class="text-sm font-normal text-neutral-400">· {{ t('count.tracks', { count: total }) }}</span>
        </h2>
        <template v-if="queue.length">
          <button
            type="button"
            class="min-h-11 shrink-0 rounded-full px-4 font-semibold active:bg-neutral-800"
            :class="editing ? 'text-accent' : 'text-neutral-300'"
            :aria-pressed="editing"
            @click="editing ? stopEditing() : (editing = true)"
          >
            {{ editing ? t('common.done') : t('common.edit') }}
          </button>
          <button
            type="button"
            class="grid size-11 place-items-center rounded-full text-neutral-300 active:bg-neutral-800"
            :aria-label="t('queue.moreOptions')"
            @click="openMore"
          >
            <Icon name="more" class="size-6" />
          </button>
        </template>
      </div>
    </template>
    <p v-if="!queue.length" class="p-6 text-center text-neutral-400">{{ t('queue.empty') }}</p>
    <template v-else>
      <EditableTrackList
        v-if="editing"
        :tracks="editRows"
        :selected="chosen"
        @toggle="toggle"
        @remove="report(actions.removeFromQueue([$event]))"
        @move="(from, to) => report(actions.moveInQueue(from, to))"
      />
      <ol v-else ref="list">
        <li v-for="(track, i) in queue" :key="keys[i]">
          <button
            type="button"
            class="flex w-full items-center gap-3 px-4 py-2 text-left active:bg-neutral-800"
            :class="{ 'bg-neutral-800/70': track['playlist index'] === getters.currentIndex.value }"
            :aria-current="track['playlist index'] === getters.currentIndex.value ? 'true' : undefined"
            @click="actions.playIndex(track['playlist index'])"
          >
            <img :src="artworkUrl(track, 96)" alt="" loading="lazy" class="size-12 shrink-0 rounded bg-neutral-800 object-cover" />
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-2">
                <PlayingBars v-if="track['playlist index'] === getters.currentIndex.value && getters.isPlaying.value" />
                <span class="truncate font-medium">{{ track.title }}</span>
              </span>
              <span class="block truncate text-sm text-neutral-400">{{ track.artist }}</span>
            </span>
            <span class="text-sm tabular-nums text-neutral-400">{{ formatTime(track.duration) }}</span>
          </button>
        </li>
      </ol>
      <LoadMore
        v-if="queue.length < total"
        :loading="getters.queueLoading.value"
        :error="getters.queueLoadError.value"
        :done="false"
        @more="actions.loadMoreQueue"
      />
    </template>
    <div class="h-4" />
    <SelectionBar v-if="editing" :count="indices.length" :actions="selectionActions" @clear="clear" />
  </BottomSheet>
</template>
