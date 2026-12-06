export type AnilistScoreFormat = 'POINT_100' | 'POINT_10_DECIMAL' | 'POINT_10' | 'POINT_5' | 'POINT_3';

export type AnilistSyncDisabledReason = 'permission_denied' | 'missing_token' | 'user_disabled';

export interface AnilistSettings {
  connected: boolean;
  username: string | null;
  scoreFormat: AnilistScoreFormat | null;
  enabled: boolean;
  effectiveEnabled: boolean;
  disabledReason: AnilistSyncDisabledReason | null;
  autoSyncOnStatusChange: boolean;
  autoSyncOnProgressUpdate: boolean;
  autoSyncOnRatingChange: boolean;
  lastSyncedAt: string | null;
}

export interface UpsertAnilistSettingsPayload {
  accessToken?: string;
  enabled?: boolean;
  autoSyncOnStatusChange?: boolean;
  autoSyncOnProgressUpdate?: boolean;
  autoSyncOnRatingChange?: boolean;
}

export interface AnilistTokenValidationResult {
  valid: boolean;
  username?: string;
  scoreFormat?: AnilistScoreFormat;
}

export interface AnilistMedia {
  id: number;
  title: string;
  format: string | null;
  status: string | null;
  chapters: number | null;
  volumes: number | null;
  coverUrl: string | null;
  siteUrl: string;
}

export interface AnilistSearchResult {
  results: AnilistMedia[];
}

export interface AnilistLinkedBook {
  bookId: number;
  title: string | null;
  authorName: string | null;
  mediaId: number;
  mediaTitle: string | null;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
}

export interface AnilistBookSyncState {
  bookId: number;
  linked: boolean;
  mediaId: number | null;
  mediaTitle: string | null;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
  lastSyncedStatus: string | null;
  lastSyncedProgress: number | null;
  lastSyncedProgressVolumes: number | null;
  syncError: string | null;
}

export interface LinkAnilistBookPayload {
  mediaId: number;
  linkSeries?: boolean;
}

export interface UpdateAnilistBookSyncPayload {
  syncEnabled: boolean;
}

export interface AnilistLinkResult {
  mediaId: number;
  mediaTitle: string;
  linkedBooks: number;
}

export interface AnilistSyncResult {
  synced: number;
  failed: number;
  skipped: number;
}

export interface AnilistAuthUrl {
  url: string | null;
}
