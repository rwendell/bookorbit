import { ref } from 'vue'
import type { AnilistSyncResult } from '@bookorbit/types'
import { startAnilistSync } from '../api/anilist.api'

const syncing = ref(false)
const lastResult = ref<AnilistSyncResult | null>(null)
const error = ref<string | null>(null)

export function useAnilistSync() {
  async function syncAll(): Promise<void> {
    syncing.value = true
    error.value = null
    lastResult.value = null
    try {
      lastResult.value = await startAnilistSync()
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to sync AniList'
    } finally {
      syncing.value = false
    }
  }

  return { syncing, lastResult, error, syncAll }
}
