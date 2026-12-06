import { computed, ref, watch, type Ref } from 'vue'
import type { AnilistBookSyncState, AnilistMedia } from '@bookorbit/types'
import { usePermissions } from '@/features/auth/composables/usePermissions'
import {
  fetchAnilistBookSyncState,
  linkAnilistBook,
  searchAnilist,
  syncAnilistBook,
  unlinkAnilistBook,
  updateAnilistBookSyncState,
} from '../api/anilist.api'
import { useAnilistSettings } from './useAnilistSettings'

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function useAnilistBookSyncState(bookId: Ref<number>) {
  const { hasPermission } = usePermissions()
  const { settings, fetchSettings } = useAnilistSettings()

  const state = ref<AnilistBookSyncState | null>(null)
  const settingsLoaded = ref(false)
  const loading = ref(false)
  const saving = ref(false)
  const syncing = ref(false)
  const linking = ref(false)
  const searching = ref(false)
  const error = ref<string | null>(null)
  const searchQuery = ref('')
  const searchResults = ref<AnilistMedia[]>([])

  let stateRequestId = 0

  const canUseAnilistSync = computed(() => hasPermission('anilist_sync'))
  const visible = computed(() => canUseAnilistSync.value && settingsLoaded.value && settings.value?.effectiveEnabled === true)
  const linked = computed(() => state.value?.linked === true)
  const syncEnabled = computed(() => state.value?.syncEnabled === true)
  const disabled = computed(() => loading.value || saving.value || syncing.value || linking.value)
  const statusText = computed(() => {
    if (error.value) return error.value
    if (syncing.value) return 'Syncing...'
    if (saving.value || linking.value) return 'Saving...'
    if (loading.value) return 'Loading...'
    if (!state.value?.linked) return 'Not linked'
    if (state.value.syncError) return `Error: ${state.value.syncError}`
    if (!state.value.syncEnabled) return 'Sync paused'
    if (state.value.lastSyncedAt) return `Synced ${formatDateTime(state.value.lastSyncedAt)}`
    return 'Linked'
  })
  const statusClass = computed(() => (error.value || state.value?.syncError ? 'text-destructive' : 'text-muted-foreground'))

  watch(
    canUseAnilistSync,
    async (allowed) => {
      settingsLoaded.value = false
      if (!allowed) return
      await fetchSettings()
      settingsLoaded.value = true
    },
    { immediate: true },
  )

  watch(
    [bookId, visible],
    async ([currentBookId, isVisible]) => {
      const requestId = ++stateRequestId
      state.value = null
      error.value = null
      searchResults.value = []
      searchQuery.value = ''

      if (!isVisible) {
        loading.value = false
        return
      }

      loading.value = true
      try {
        const nextState = await fetchAnilistBookSyncState(currentBookId)
        if (requestId === stateRequestId) state.value = nextState
      } catch {
        if (requestId === stateRequestId) error.value = 'Unable to load AniList sync state.'
      } finally {
        if (requestId === stateRequestId) loading.value = false
      }
    },
    { immediate: true },
  )

  async function refreshState(): Promise<void> {
    const targetBookId = bookId.value
    const nextState = await fetchAnilistBookSyncState(targetBookId)
    if (bookId.value === targetBookId) state.value = nextState
  }

  async function search(): Promise<void> {
    const query = searchQuery.value.trim()
    if (!query || searching.value) return
    searching.value = true
    error.value = null
    try {
      searchResults.value = await searchAnilist(query)
    } catch {
      error.value = 'AniList search failed.'
    } finally {
      searching.value = false
    }
  }

  async function link(mediaId: number, linkSeries: boolean): Promise<boolean> {
    if (!visible.value || linking.value) return false
    linking.value = true
    error.value = null
    try {
      await linkAnilistBook(bookId.value, { mediaId, linkSeries })
      await refreshState()
      searchResults.value = []
      searchQuery.value = ''
      return true
    } catch {
      error.value = 'Failed to link this book to AniList.'
      return false
    } finally {
      linking.value = false
    }
  }

  async function unlink(): Promise<boolean> {
    if (!visible.value || saving.value) return false
    saving.value = true
    error.value = null
    try {
      await unlinkAnilistBook(bookId.value)
      await refreshState()
      return true
    } catch {
      error.value = 'Failed to unlink this book from AniList.'
      return false
    } finally {
      saving.value = false
    }
  }

  async function setSyncEnabled(value: boolean): Promise<void> {
    if (!visible.value || saving.value || !state.value?.linked) return
    const previous = state.value
    state.value = { ...state.value, syncEnabled: value }
    saving.value = true
    error.value = null
    try {
      const nextState = await updateAnilistBookSyncState(bookId.value, { syncEnabled: value })
      state.value = nextState
    } catch {
      state.value = previous
      error.value = 'Failed to save AniList sync setting.'
    } finally {
      saving.value = false
    }
  }

  async function syncNow(): Promise<void> {
    if (!visible.value || syncing.value || !state.value?.linked) return
    syncing.value = true
    error.value = null
    try {
      const result = await syncAnilistBook(bookId.value)
      state.value = result.state
      if (result.result === 'failed') error.value = 'AniList sync failed.'
    } catch {
      error.value = 'Failed to sync this book with AniList.'
    } finally {
      syncing.value = false
    }
  }

  return {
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
  }
}
