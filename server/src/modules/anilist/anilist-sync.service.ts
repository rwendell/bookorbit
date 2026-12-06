import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type {
  AnilistBookSyncState,
  AnilistLinkedBook,
  AnilistLinkResult,
  AnilistMedia,
  AnilistScoreFormat,
  AnilistSyncResult,
  ReadStatus,
} from '@bookorbit/types';

import { sanitizeLogValue } from '../../common/utils/log-sanitize.utils';
import { ANILIST_STATUS, type AnilistStatus } from './anilist.constants';
import { AnilistClientService, type AnilistSaveEntryInput } from './anilist-client.service';
import { AnilistRepository, type AnilistBookSyncData } from './anilist.repository';
import { AnilistSettingsService } from './anilist-settings.service';

export interface AnilistSyncPayload {
  status: AnilistStatus;
  progress: number | null;
  progressVolumes: number | null;
  score: number | null;
}

const COMPLETED_STATUSES = new Set<ReadStatus>(['read', 'skimmed']);
const READING_STATUSES = new Set<ReadStatus>(['reading', 'rereading']);

export function parseSeriesIndex(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : null;
}

export function mapScore(rating: number | null, format: AnilistScoreFormat | null): number | null {
  if (rating === null || !format) return null;
  switch (format) {
    case 'POINT_100':
      return Math.round(rating * 20);
    case 'POINT_10_DECIMAL':
      return Math.round(rating * 20) / 10;
    case 'POINT_10':
      return Math.round(rating * 2);
    case 'POINT_5':
      return Math.round(rating);
    case 'POINT_3':
      if (rating <= 1.5) return 1;
      if (rating <= 3.5) return 2;
      return 3;
  }
}

function aggregateRating(books: AnilistBookSyncData[]): number | null {
  const ratings = books.map((book) => book.ratingExact).filter((rating): rating is number => rating !== null);
  if (ratings.length === 0) return null;
  return ratings.reduce((total, rating) => total + rating, 0) / ratings.length;
}

function isChapterUnit(book: AnilistBookSyncData): boolean {
  return book.seriesUnit === 'chapter' || book.seriesUnit === 'issue';
}

export function computeSyncPayload(books: AnilistBookSyncData[], scoreFormat: AnilistScoreFormat | null): AnilistSyncPayload | null {
  const activeBooks = books.filter((book) => book.syncEnabled);
  if (activeBooks.length === 0) return null;

  let status: AnilistStatus = ANILIST_STATUS.PLANNING;
  if (activeBooks.every((book) => COMPLETED_STATUSES.has(book.status))) {
    status = ANILIST_STATUS.COMPLETED;
  } else if (activeBooks.some((book) => READING_STATUSES.has(book.status))) {
    status = activeBooks.some((book) => book.status === 'rereading') ? ANILIST_STATUS.REPEATING : ANILIST_STATUS.CURRENT;
  } else if (activeBooks.some((book) => book.status === 'on_hold')) {
    status = ANILIST_STATUS.PAUSED;
  } else if (activeBooks.some((book) => book.status === 'abandoned')) {
    status = ANILIST_STATUS.DROPPED;
  } else if (activeBooks.some((book) => COMPLETED_STATUSES.has(book.status))) {
    status = ANILIST_STATUS.CURRENT;
  }

  let progress = 0;
  let progressVolumes = 0;

  for (const book of activeBooks) {
    const index = parseSeriesIndex(book.seriesIndex);
    if (index === null) continue;
    if (isChapterUnit(book)) {
      progress = Math.max(progress, COMPLETED_STATUSES.has(book.status) ? index : READING_STATUSES.has(book.status) ? Math.max(index - 1, 0) : 0);
    } else {
      progressVolumes = Math.max(
        progressVolumes,
        COMPLETED_STATUSES.has(book.status) ? index : READING_STATUSES.has(book.status) ? Math.max(index - 1, 0) : 0,
      );
    }
  }

  return {
    status,
    progress: progress > 0 ? progress : null,
    progressVolumes: progressVolumes > 0 ? progressVolumes : null,
    score: mapScore(aggregateRating(activeBooks), scoreFormat),
  };
}

@Injectable()
export class AnilistSyncService {
  private readonly logger = new Logger(AnilistSyncService.name);
  private readonly bookSyncLocks = new Map<string, Promise<void>>();

  constructor(
    private readonly repo: AnilistRepository,
    private readonly client: AnilistClientService,
    private readonly settingsService: AnilistSettingsService,
  ) {}

  async search(userId: number, query: string): Promise<AnilistMedia[]> {
    const token = await this.settingsService.getTokenForUser(userId);
    if (!token) throw new BadRequestException('AniList is not connected');
    return this.client.searchManga(userId, token, query.trim());
  }

  async linkBook(userId: number, bookId: number, mediaId: number, linkSeries = false): Promise<AnilistLinkResult> {
    const token = await this.settingsService.getTokenForUser(userId);
    if (!token) throw new BadRequestException('AniList is not connected');

    const media = await this.client.getManga(userId, token, mediaId);
    if (!media) throw new NotFoundException('AniList manga not found');

    const book = await this.repo.findBookSyncData(userId, bookId);
    if (!book) throw new NotFoundException('Book not found');

    const targetBookIds = [bookId];
    if (linkSeries && book.seriesId !== null) {
      const seriesBookIds = await this.repo.findBookIdsInSeries(book.libraryId, book.seriesId);
      for (const id of seriesBookIds) {
        if (!targetBookIds.includes(id)) targetBookIds.push(id);
      }
    }

    for (const targetBookId of targetBookIds) {
      await this.repo.upsertBookState({
        userId,
        bookId: targetBookId,
        mediaId: media.id,
        mediaTitle: media.title,
        mediaChapters: media.chapters,
        mediaVolumes: media.volumes,
      });
    }

    return { mediaId: media.id, mediaTitle: media.title, linkedBooks: targetBookIds.length };
  }

  async unlinkBook(userId: number, bookId: number): Promise<void> {
    await this.repo.deleteBookState(userId, bookId);
  }

  async setBookSyncEnabled(userId: number, bookId: number, syncEnabled: boolean): Promise<AnilistBookSyncState> {
    const state = await this.repo.setBookSyncEnabled(userId, bookId, syncEnabled);
    if (!state) throw new NotFoundException('Book is not linked to AniList');
    return this.toBookSyncState(state);
  }

  async getBookSyncState(userId: number, bookId: number): Promise<AnilistBookSyncState> {
    const state = await this.repo.findBookState(userId, bookId);
    if (!state) {
      return {
        bookId,
        linked: false,
        mediaId: null,
        mediaTitle: null,
        syncEnabled: false,
        lastSyncedAt: null,
        lastSyncedStatus: null,
        lastSyncedProgress: null,
        lastSyncedProgressVolumes: null,
        syncError: null,
      };
    }
    return this.toBookSyncState(state);
  }

  async listLinkedBooks(userId: number): Promise<AnilistLinkedBook[]> {
    const rows = await this.repo.listLinkedBooks(userId);
    return rows.map((row) => ({
      bookId: row.bookId,
      title: row.title,
      authorName: null,
      mediaId: row.mediaId,
      mediaTitle: row.mediaTitle,
      syncEnabled: row.syncEnabled,
      lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
      syncError: row.syncError,
    }));
  }

  async syncBook(userId: number, bookId: number): Promise<'synced' | 'skipped' | 'failed'> {
    const state = await this.repo.findBookState(userId, bookId);
    if (!state || !state.syncEnabled) return 'skipped';
    return this.syncMedia(userId, state.mediaId);
  }

  async syncAll(userId: number): Promise<AnilistSyncResult> {
    const mediaIds = await this.repo.findLinkedMediaIds(userId);
    let synced = 0;
    let failed = 0;
    let skipped = 0;

    for (const mediaId of mediaIds) {
      const result = await this.syncMedia(userId, mediaId);
      if (result === 'synced') synced++;
      else if (result === 'failed') failed++;
      else skipped++;
    }

    if (synced > 0) await this.settingsService.recordSyncedAt(userId);
    return { synced, failed, skipped };
  }

  private async syncMedia(userId: number, mediaId: number): Promise<'synced' | 'skipped' | 'failed'> {
    return this.withMediaLock(userId, mediaId, async () => {
      const [token, settings] = await Promise.all([this.settingsService.getTokenForUser(userId), this.settingsService.getSettings(userId)]);
      if (!token) return 'skipped';

      const books = await this.repo.findLinkedBooksForMedia(userId, mediaId);
      if (books.length === 0) return 'skipped';

      const payload = computeSyncPayload(books, settings.scoreFormat);
      if (!payload) return 'skipped';

      const input: AnilistSaveEntryInput = {
        mediaId,
        status: payload.status,
        progress: payload.progress,
        progressVolumes: payload.progressVolumes,
        score: payload.score,
      };

      try {
        await this.client.saveEntry(userId, token, input);
        await this.repo.markMediaSynced(userId, mediaId, {
          status: payload.status,
          progress: payload.progress,
          progressVolumes: payload.progressVolumes,
          rating: payload.score,
        });
        return 'synced';
      } catch (err) {
        const error = sanitizeLogValue(err instanceof Error ? err.message : String(err));
        await this.repo.markMediaSyncError(userId, mediaId, error);
        this.logger.warn(`[anilist.sync_media] [fail] userId=${userId} mediaId=${mediaId} error="${error}" - sync failed`);
        return 'failed';
      }
    });
  }

  private async withMediaLock<T>(userId: number, mediaId: number, operation: () => Promise<T>): Promise<T> {
    const key = `${userId}:${mediaId}`;
    const previous = this.bookSyncLocks.get(key);
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.bookSyncLocks.set(key, current);

    if (previous) await previous;
    try {
      return await operation();
    } finally {
      if (this.bookSyncLocks.get(key) === current) this.bookSyncLocks.delete(key);
      release();
    }
  }

  private toBookSyncState(state: {
    bookId: number;
    mediaId: number;
    mediaTitle: string | null;
    syncEnabled: boolean;
    lastSyncedAt: Date | null;
    lastSyncedStatus: string | null;
    lastSyncedProgress: number | null;
    lastSyncedProgressVolumes: number | null;
    syncError: string | null;
  }): AnilistBookSyncState {
    return {
      bookId: state.bookId,
      linked: true,
      mediaId: state.mediaId,
      mediaTitle: state.mediaTitle,
      syncEnabled: state.syncEnabled,
      lastSyncedAt: state.lastSyncedAt?.toISOString() ?? null,
      lastSyncedStatus: state.lastSyncedStatus,
      lastSyncedProgress: state.lastSyncedProgress,
      lastSyncedProgressVolumes: state.lastSyncedProgressVolumes,
      syncError: state.syncError,
    };
  }
}
