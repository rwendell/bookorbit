export const ANILIST_GRAPHQL_URL = 'https://graphql.anilist.co';
export const ANILIST_AUTHORIZE_URL = 'https://anilist.co/api/v2/oauth/authorize';
export const ANILIST_MIN_INTERVAL_MS = 700;
export const ANILIST_MAX_RETRIES = 2;

export const ANILIST_STATUS = {
  CURRENT: 'CURRENT',
  PLANNING: 'PLANNING',
  COMPLETED: 'COMPLETED',
  DROPPED: 'DROPPED',
  PAUSED: 'PAUSED',
  REPEATING: 'REPEATING',
} as const;

export type AnilistStatus = (typeof ANILIST_STATUS)[keyof typeof ANILIST_STATUS];
