<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { onMounted, ref, watch } from 'vue'
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Unlink } from '@lucide/vue'
import { toast } from 'vue-sonner'
import type { AnilistLinkedBook } from '@bookorbit/types'
import { fetchAnilistLinkedBooks, syncAnilistBook, unlinkAnilistBook } from '../api/anilist.api'
import { useAnilistSync } from '../composables/useAnilistSync'

const books = ref<AnilistLinkedBook[]>([])
const loading = ref(true)
const loadError = ref(false)
const syncingBookId = ref<number | null>(null)
const unlinkingBookId = ref<number | null>(null)
const { syncing, lastResult, error: syncError, syncAll } = useAnilistSync()

function formatDateTime(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
}

async function loadBooks(): Promise<void> {
  loading.value = true
  loadError.value = false
  try {
    books.value = await fetchAnilistLinkedBooks()
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

onMounted(loadBooks)

watch(lastResult, (result) => {
  if (!result) return
  toast.success(`AniList sync finished: ${result.synced} synced, ${result.skipped} skipped, ${result.failed} failed`)
})

watch(syncError, (message) => {
  if (message) toast.error(message)
})

async function handleSyncAll() {
  await syncAll()
  await loadBooks()
}

async function handleSyncBook(book: AnilistLinkedBook) {
  syncingBookId.value = book.bookId
  try {
    const result = await syncAnilistBook(book.bookId)
    if (result.result === 'synced') toast.success(`Synced ${book.mediaTitle ?? 'AniList entry'}`)
    else if (result.result === 'failed') toast.error('AniList sync failed; check the server logs')
    else toast.info('Nothing to sync for that book')
    await loadBooks()
  } catch {
    toast.error('Failed to sync with AniList')
  } finally {
    syncingBookId.value = null
  }
}

async function handleUnlink(book: AnilistLinkedBook) {
  unlinkingBookId.value = book.bookId
  try {
    await unlinkAnilistBook(book.bookId)
    await loadBooks()
    toast.success('AniList link removed')
  } catch {
    toast.error('Failed to remove the AniList link')
  } finally {
    unlinkingBookId.value = null
  }
}
</script>

<template>
  <div class="border border-border rounded-lg bg-card px-4 py-4 md:px-5 md:py-5 shadow-xs space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p class="font-medium text-sm">Linked books</p>
        <p class="text-xs text-muted-foreground mt-0.5">Books linked to an AniList manga. Open a book's details to link or change its entry.</p>
      </div>
      <Button variant="outline" size="sm" type="button" :disabled="syncing || books.length === 0" @click="handleSyncAll">
        <Loader2 v-if="syncing" class="size-3.5 animate-spin" />
        <RefreshCw v-else class="size-3.5" />
        Sync all
      </Button>
    </div>

    <div v-if="loading" class="flex items-center gap-2 text-xs text-muted-foreground py-4">
      <Loader2 class="size-3.5 animate-spin" />
      Loading books...
    </div>

    <div v-else-if="loadError" class="flex items-center gap-2 text-xs text-destructive py-2">
      <AlertCircle class="size-3.5 shrink-0" />
      Failed to load linked books.
      <Button variant="link" size="sm" type="button" class="h-auto p-0" @click="loadBooks">Retry</Button>
    </div>

    <div v-else-if="books.length === 0" class="text-xs text-muted-foreground py-2">No books linked to AniList yet.</div>

    <div v-else class="divide-y divide-border/60">
      <div v-for="book in books" :key="book.bookId" class="flex items-center gap-3 py-2.5">
        <div class="min-w-0 flex-1">
          <p class="text-sm truncate">{{ book.title ?? 'Untitled' }}</p>
          <p class="text-xs text-muted-foreground truncate">
            {{ book.mediaTitle ?? `AniList #${book.mediaId}` }}
            <span v-if="book.lastSyncedAt"> · synced {{ formatDateTime(book.lastSyncedAt) }}</span>
          </p>
          <p v-if="book.syncError" class="mt-0.5 flex items-center gap-1 text-[11px] text-destructive">
            <AlertCircle class="size-3 shrink-0" />
            {{ book.syncError }}
          </p>
          <p v-else-if="!book.syncEnabled" class="mt-0.5 text-[11px] text-muted-foreground">Sync paused for this book</p>
          <p v-else class="mt-0.5 flex items-center gap-1 text-[11px] text-green-600">
            <CheckCircle2 class="size-3 shrink-0" />
            Linked
          </p>
        </div>
        <Button variant="outline" size="sm" type="button" :disabled="syncingBookId === book.bookId" @click="handleSyncBook(book)">
          <Loader2 v-if="syncingBookId === book.bookId" class="size-3 animate-spin" />
          <RefreshCw v-else class="size-3" />
          Sync
        </Button>
        <Button variant="ghost" size="sm" type="button" :disabled="unlinkingBookId === book.bookId" @click="handleUnlink(book)">
          <Loader2 v-if="unlinkingBookId === book.bookId" class="size-3 animate-spin" />
          <Unlink v-else class="size-3" />
        </Button>
      </div>
    </div>
  </div>
</template>
