<script setup lang="ts">
import { t } from '@/i18n'
import type { Route } from './browse/nav'
import BottomSheet from './BottomSheet.vue'
import NowPlayingBody from './NowPlayingBody.vue'

const emit = defineEmits<{ close: []; queue: []; outputs: [roomId: string]; go: [route: Route] }>()
</script>

<template>
  <BottomSheet :label="t('nowPlaying.title')" full @close="emit('close')">
    <template #default="{ close, pull }">
      <NowPlayingBody
        closable
        :pull="pull"
        @close="close"
        @queue="emit('queue')"
        @outputs="emit('outputs', $event)"
        @go="emit('go', $event)"
      />
    </template>
  </BottomSheet>
</template>
