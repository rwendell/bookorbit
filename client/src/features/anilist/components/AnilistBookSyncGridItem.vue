<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { computed, ref } from 'vue'
import { ExternalLink, Link2, Loader2, RefreshCw, Search, Unlink } from '@lucide/vue'
import { toast } from 'vue-sonner'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'
import type { AnilistMedia } from '@bookorbit/types'
import { useAnilistBookSyncState } from '../composables/useAnilistBookSyncState'

const props = defineProps<{ bookId: number }>()
const bookIdRef = computed(() => props.bookId)
const {
  visible,
  linked,
  syncEnabled,
  statusText,
  statusClass,
  disabled,
  loading,
  searching,
  searchQuery,
  searchResults,
  search,
  link,
  unlink,
  syncNow,
  setSyncEnabled,
} = useAnilistBookSyncState(bookIdRef)

const searchOpen = ref(false)
const linkSeries = ref(true)

function toggleSearch() {
  searchOpen.value = !searchOpen.value
}

async function handleLink(media: AnilistMedia) {
  const success = await link(media.id, linkSeries.value)
  if (success) {
    toast.success(`Linked to ${media.title}`)
    searchOpen.value = false
  } else {
    toast.error('Failed to link to AniList')
  }
}

async function handleUnlink() {
  const success = await unlink()
  if (success) toast.success('AniList link removed')
}

async function handleSearch() {
  await search()
}

async function handleSyncNow() {
  await syncNow()
}

function handleSyncToggle(value: boolean) {
  void setSyncEnabled(value)
}
</script>

<template>
  <div v-if="visible" class="min-w-0">
    <dt class="text-[10px] uppercase tracking-wider font-medium text-muted-foreground">AniList Sync</dt>
    <dd class="mt-0.5 space-y-2">
      <div v-if="linked" class="flex flex-wrap items-center gap-2">
        <ToggleSwitch
          :model-value="syncEnabled"
          :disabled="disabled"
          aria-label="Sync this book with AniList"
          @update:model-value="handleSyncToggle"
        />
        <span class="min-w-0 truncate text-sm" :class="statusClass">{{ statusText }}</span>
        <Button variant="outline" size="sm" type="button" :disabled="disabled" @click="handleSyncNow">
          <RefreshCw class="size-3.5" />
          Sync now
        </Button>
        <Button variant="ghost" size="sm" type="button" :disabled="disabled" @click="handleUnlink">
          <Unlink class="size-3.5" />
          Unlink
        </Button>
      </div>

      <div v-else class="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" type="button" :disabled="disabled" @click="toggleSearch">
          <Link2 class="size-3.5" />
          Link AniList
        </Button>
        <span v-if="loading" class="flex items-center gap-1 text-xs text-muted-foreground">
          <Loader2 class="size-3 animate-spin" />
          Loading...
        </span>
        <span v-else class="text-xs text-muted-foreground">Not linked</span>
      </div>

      <div v-if="searchOpen && !linked" class="rounded-md border border-border bg-background p-3 space-y-3">
        <div class="flex gap-2">
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Search AniList manga by title"
            class="flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/50"
            @keydown.enter.prevent="handleSearch"
          />
          <Button size="sm" type="button" :disabled="searching || !searchQuery.trim()" @click="handleSearch">
            <Loader2 v-if="searching" class="size-3 animate-spin" />
            <Search v-else class="size-3" />
            Search
          </Button>
        </div>

        <label class="flex items-center gap-2 text-xs text-muted-foreground">
          <input v-model="linkSeries" type="checkbox" class="size-3.5 rounded border-border" />
          Link every book in this series to the same AniList entry
        </label>

        <div v-if="searchResults.length > 0" class="max-h-72 overflow-y-auto divide-y divide-border/60">
          <div v-for="media in searchResults" :key="media.id" class="flex items-center gap-3 py-2">
            <img v-if="media.coverUrl" :src="media.coverUrl" :alt="media.title" class="h-14 w-10 rounded-xs object-cover" loading="lazy" />
            <div class="min-w-0 flex-1">
              <p class="text-sm truncate">{{ media.title }}</p>
              <p class="text-[11px] text-muted-foreground">
                {{ media.format ?? 'MANGA' }}
                <span v-if="media.chapters"> · {{ media.chapters }} chapters</span>
                <span v-if="media.volumes"> · {{ media.volumes }} volumes</span>
              </p>
            </div>
            <a :href="media.siteUrl" target="_blank" rel="noopener" class="text-muted-foreground hover:text-foreground" aria-label="Open on AniList">
              <ExternalLink class="size-3.5" />
            </a>
            <Button size="sm" type="button" :disabled="disabled" @click="handleLink(media)">
              <Loader2 v-if="disabled" class="size-3 animate-spin" />
              <Link2 v-else class="size-3" />
              Link
            </Button>
          </div>
        </div>
        <p v-else-if="searching" class="flex items-center gap-1 text-xs text-muted-foreground">
          <Loader2 class="size-3 animate-spin" />
          Searching...
        </p>
      </div>
    </dd>
  </div>
</template>
