import { Injectable, Logger } from '@nestjs/common';
import type { AnilistMedia, AnilistScoreFormat } from '@bookorbit/types';

import { sanitizeLogValue } from '../../common/utils/log-sanitize.utils';
import { ANILIST_GRAPHQL_URL, ANILIST_MAX_RETRIES } from './anilist.constants';
import { AnilistQueueService } from './anilist-queue.service';

interface AnilistGraphQlResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

interface AnilistViewerResponse {
  Viewer: {
    id: number;
    name: string;
    mediaListOptions: { scoreFormat: AnilistScoreFormat } | null;
  } | null;
}

interface AnilistMediaNode {
  id: number;
  title: { romaji: string | null; english: string | null; native: string | null } | null;
  format: string | null;
  status: string | null;
  chapters: number | null;
  volumes: number | null;
  coverImage: { large: string | null } | null;
  siteUrl: string | null;
}

interface AnilistSearchResponse {
  Page: { media: AnilistMediaNode[] } | null;
}

interface AnilistMediaResponse {
  Media: AnilistMediaNode | null;
}

interface AnilistSaveResponse {
  SaveMediaListEntry: {
    id: number;
    status: string | null;
    progress: number | null;
    progressVolumes: number | null;
    score: number | null;
  } | null;
}

export interface AnilistSaveEntryInput {
  mediaId: number;
  status: string;
  progress: number | null;
  progressVolumes: number | null;
  score: number | null;
}

export interface AnilistSavedEntry {
  status: string;
  progress: number | null;
  progressVolumes: number | null;
  score: number | null;
}

const MEDIA_FIELDS = `
  id
  title { romaji english native }
  format
  status
  chapters
  volumes
  coverImage { large }
  siteUrl
`;

@Injectable()
export class AnilistClientService {
  private readonly logger = new Logger(AnilistClientService.name);

  constructor(private readonly queue: AnilistQueueService) {}

  async validateToken(userId: number, token: string): Promise<{ username: string; scoreFormat: AnilistScoreFormat | null } | null> {
    const data = await this.query<AnilistViewerResponse>(userId, token, `query { Viewer { id name mediaListOptions { scoreFormat } } }`);
    if (!data.Viewer) return null;
    return { username: data.Viewer.name, scoreFormat: data.Viewer.mediaListOptions?.scoreFormat ?? null };
  }

  async searchManga(userId: number, token: string, search: string, limit = 10): Promise<AnilistMedia[]> {
    const data = await this.query<AnilistSearchResponse>(
      userId,
      token,
      `query ($search: String!) {
        Page(perPage: ${Math.min(Math.max(limit, 1), 20)}) {
          media(search: $search, type: MANGA, sort: SEARCH_MATCH) { ${MEDIA_FIELDS} }
        }
      }`,
      { search },
    );
    return (data.Page?.media ?? []).map((node) => this.toMedia(node));
  }

  async getManga(userId: number, token: string, mediaId: number): Promise<AnilistMedia | null> {
    const data = await this.query<AnilistMediaResponse>(userId, token, `query ($id: Int!) { Media(id: $id, type: MANGA) { ${MEDIA_FIELDS} } }`, {
      id: mediaId,
    });
    return data.Media ? this.toMedia(data.Media) : null;
  }

  async saveEntry(userId: number, token: string, input: AnilistSaveEntryInput): Promise<AnilistSavedEntry> {
    const data = await this.query<AnilistSaveResponse>(
      userId,
      token,
      `mutation ($mediaId: Int, $status: MediaListStatus, $progress: Int, $progressVolumes: Int, $score: Float) {
        SaveMediaListEntry(mediaId: $mediaId, status: $status, progress: $progress, progressVolumes: $progressVolumes, score: $score) {
          id status progress progressVolumes score
        }
      }`,
      {
        mediaId: input.mediaId,
        status: input.status,
        ...(input.progress !== null ? { progress: input.progress } : {}),
        ...(input.progressVolumes !== null ? { progressVolumes: input.progressVolumes } : {}),
        ...(input.score !== null ? { score: input.score } : {}),
      },
    );

    if (!data.SaveMediaListEntry) throw new Error('AniList returned no media list entry');
    return { ...data.SaveMediaListEntry, status: data.SaveMediaListEntry.status ?? input.status };
  }

  private toMedia(node: AnilistMediaNode): AnilistMedia {
    return {
      id: node.id,
      title: node.title?.english ?? node.title?.romaji ?? node.title?.native ?? `AniList #${node.id}`,
      format: node.format,
      status: node.status,
      chapters: node.chapters,
      volumes: node.volumes,
      coverUrl: node.coverImage?.large ?? null,
      siteUrl: node.siteUrl ?? `https://anilist.co/manga/${node.id}`,
    };
  }

  private async query<T>(userId: number, token: string, query: string, variables?: Record<string, unknown>, attempt = 0): Promise<T> {
    await this.queue.throttle(userId);

    let response: Response;
    try {
      response = await fetch(ANILIST_GRAPHQL_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'BookOrbit AniList Sync (https://bookorbit.app)',
        },
        body: JSON.stringify({ query, variables }),
      });
    } catch (err) {
      const errorClass = err instanceof Error ? err.constructor.name : 'UnknownError';
      const error = sanitizeLogValue(err instanceof Error ? err.message : String(err));
      this.logger.error(`[anilist.client] [fail] userId=${userId} attempt=${attempt} errorClass=${errorClass} error="${error}" - fetch failed`);
      throw err;
    }

    if (response.status === 429 || response.status === 503) {
      if (attempt >= ANILIST_MAX_RETRIES) {
        this.logger.error(
          `[anilist.client] [fail] userId=${userId} attempt=${attempt} status=${response.status} errorClass=RateLimitError error="rate limit exceeded after retries" - giving up`,
        );
        throw new Error('AniList rate limit exceeded');
      }
      const retryAfter = Number(response.headers.get('retry-after'));
      const backoffMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : Math.pow(2, attempt + 1) * 1000;
      this.logger.warn(`[anilist.client] userId=${userId} attempt=${attempt} status=${response.status} backoffMs=${backoffMs} - backing off`);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
      return this.query<T>(userId, token, query, variables, attempt + 1);
    }

    if (!response.ok) {
      this.logger.error(
        `[anilist.client] [fail] userId=${userId} status=${response.status} errorClass=HttpError${response.status} error="unexpected HTTP status" - request failed`,
      );
      throw new Error(`AniList API error: ${response.status}`);
    }

    const json = (await response.json()) as AnilistGraphQlResponse<T>;
    if (json.errors?.length) {
      const error = sanitizeLogValue(json.errors[0].message);
      this.logger.error(`[anilist.client] [fail] userId=${userId} errorClass=GraphQLError error="${error}" - GraphQL error`);
      throw new Error(`AniList GraphQL error: ${json.errors[0].message}`);
    }
    if (!json.data) throw new Error('AniList returned no data');
    return json.data;
  }
}
