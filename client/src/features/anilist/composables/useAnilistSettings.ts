import { ref } from 'vue'
import type { AnilistSettings, AnilistTokenValidationResult, UpsertAnilistSettingsPayload } from '@bookorbit/types'
import { disconnectAnilist, fetchAnilistAuthUrl, fetchAnilistSettings, upsertAnilistSettings, validateAnilistToken } from '../api/anilist.api'

const settings = ref<AnilistSettings | null>(null)
const authUrl = ref<string | null>(null)
const loading = ref(false)
const saving = ref(false)
const validating = ref(false)
const error = ref<string | null>(null)

export function useAnilistSettings() {
  async function fetchSettings(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      settings.value = await fetchAnilistSettings()
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to load settings'
    } finally {
      loading.value = false
    }
  }

  async function fetchAuthUrl(): Promise<void> {
    try {
      authUrl.value = (await fetchAnilistAuthUrl()).url
    } catch {
      authUrl.value = null
    }
  }

  async function saveSettings(payload: UpsertAnilistSettingsPayload): Promise<boolean> {
    saving.value = true
    error.value = null
    try {
      settings.value = await upsertAnilistSettings(payload)
      return true
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to save settings'
      return false
    } finally {
      saving.value = false
    }
  }

  async function disconnect(): Promise<void> {
    saving.value = true
    error.value = null
    try {
      await disconnectAnilist()
      settings.value = null
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Failed to disconnect'
    } finally {
      saving.value = false
    }
  }

  async function validateToken(token?: string): Promise<AnilistTokenValidationResult> {
    validating.value = true
    try {
      return await validateAnilistToken(token)
    } catch {
      return { valid: false }
    } finally {
      validating.value = false
    }
  }

  return {
    settings,
    authUrl,
    loading,
    saving,
    validating,
    error,
    fetchSettings,
    fetchAuthUrl,
    saveSettings,
    disconnect,
    validateToken,
  }
}
