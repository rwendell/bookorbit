import { api } from '@/lib/api'
import type {
  AnilistAuthUrl,
  AnilistBookSyncState,
  AnilistLinkedBook,
  AnilistLinkResult,
  AnilistMedia,
  AnilistSettings,
  AnilistSyncResult,
  AnilistTokenValidationResult,
  LinkAnilistBookPayload,
  UpdateAnilistBookSyncPayload,
  UpsertAnilistSettingsPayload,
} from '@bookorbit/types'

const BASE = '/api/v1/anilist'

export async function fetchAnilistSettings(): Promise<AnilistSettings> {
  const res = await api(`${BASE}/settings`)
  if (!res.ok) throw new Error('Failed to fetch AniList settings')
  return res.json()
}

export async function upsertAnilistSettings(payload: UpsertAnilistSettingsPayload): Promise<AnilistSettings> {
  const res = await api(`${BASE}/settings`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { message?: string }).message ?? 'Failed to save settings')
  }
  return res.json()
}

export async function disconnectAnilist(): Promise<void> {
  const res = await api(`${BASE}/settings`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to disconnect AniList')
}

export async function validateAnilistToken(token?: string): Promise<AnilistTokenValidationResult> {
  const res = await api(`${BASE}/validate-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(token ? { token } : {}),
  })
  if (!res.ok) throw new Error('Failed to validate AniList token')
  return res.json()
}

export async function fetchAnilistAuthUrl(): Promise<AnilistAuthUrl> {
  const res = await api(`${BASE}/auth-url`)
  if (!res.ok) return { url: null }
  return res.json()
}

export async function searchAnilist(query: string): Promise<AnilistMedia[]> {
  const res = await api(`${BASE}/search?q=${encodeURIComponent(query)}`)
  if (!res.ok) throw new Error('Failed to search AniList')
  return res.json()
}

export async function startAnilistSync(): Promise<AnilistSyncResult> {
  const res = await api(`${BASE}/sync`, { method: 'POST' })
  if (!res.ok) throw new Error('Failed to sync AniList')
  return res.json()
}

export async function fetchAnilistLinkedBooks(): Promise<AnilistLinkedBook[]> {
  const res = await api(`${BASE}/books`)
  if (!res.ok) return []
  return res.json()
}

export async function fetchAnilistBookSyncState(bookId: number): Promise<AnilistBookSyncState> {
  const res = await api(`${BASE}/books/${bookId}/sync-state`)
  if (!res.ok) throw new Error('Failed to fetch AniList sync state')
  return res.json()
}

export async function updateAnilistBookSyncState(bookId: number, payload: UpdateAnilistBookSyncPayload): Promise<AnilistBookSyncState> {
  const res = await api(`${BASE}/books/${bookId}/sync-state`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error('Failed to update AniList sync state')
  return res.json()
}

export async function linkAnilistBook(bookId: number, payload: LinkAnilistBookPayload): Promise<AnilistLinkResult> {
  const res = await api(`${BASE}/books/${bookId}/link`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error('Failed to link AniList manga')
  return res.json()
}

export async function unlinkAnilistBook(bookId: number): Promise<void> {
  const res = await api(`${BASE}/books/${bookId}/link`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to unlink AniList manga')
}

export async function syncAnilistBook(bookId: number): Promise<{ result: 'synced' | 'skipped' | 'failed'; state: AnilistBookSyncState }> {
  const res = await api(`${BASE}/books/${bookId}/sync`, { method: 'POST' })
  if (!res.ok) throw new Error('Failed to sync AniList book')
  return res.json()
}
