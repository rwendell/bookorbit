import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Permission, type ReadStatus } from '@bookorbit/types';

import { DB } from '../../db';
import * as schema from '../../db/schema';
import type { AnilistBookState, AnilistUserSetting, NewAnilistBookState, NewAnilistUserSetting } from '../../db/schema';

type Db = NodePgDatabase<typeof schema>;

export interface AnilistBookSyncData {
  bookId: number;
  libraryId: number;
  title: string | null;
  seriesId: number | null;
  seriesIndex: string | null;
  seriesUnit: 'volume' | 'chapter' | 'issue' | null;
  status: ReadStatus;
  ratingExact: number | null;
  syncEnabled: boolean;
}

export interface AnilistLinkedBookRow {
  bookId: number;
  title: string | null;
  mediaId: number;
  mediaTitle: string | null;
  syncEnabled: boolean;
  lastSyncedAt: Date | null;
  syncError: string | null;
}

@Injectable()
export class AnilistRepository {
  constructor(@Inject(DB) private readonly db: Db) {}

  async findSettings(userId: number): Promise<AnilistUserSetting | undefined> {
    return this.db.query.anilistUserSettings.findFirst({
      where: eq(schema.anilistUserSettings.userId, userId),
    });
  }

  async upsertSettings(
    userId: number,
    data: Partial<Omit<AnilistUserSetting, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<AnilistUserSetting> {
    const [row] = await this.db
      .insert(schema.anilistUserSettings)
      .values({ userId, ...data } as NewAnilistUserSetting)
      .onConflictDoUpdate({
        target: schema.anilistUserSettings.userId,
        set: { ...data, updatedAt: new Date() },
      })
      .returning();
    return row!;
  }

  async deleteSettings(userId: number): Promise<void> {
    await this.db.delete(schema.anilistUserSettings).where(eq(schema.anilistUserSettings.userId, userId));
  }

  async userHasAnilistSyncPermission(userId: number): Promise<boolean> {
    const [row] = await this.db
      .select({
        isSuperuser: schema.users.isSuperuser,
        permissionName: schema.userPermissions.permissionName,
      })
      .from(schema.users)
      .leftJoin(
        schema.userPermissions,
        and(eq(schema.userPermissions.userId, schema.users.id), eq(schema.userPermissions.permissionName, Permission.AnilistSync)),
      )
      .where(and(eq(schema.users.id, userId), eq(schema.users.active, true)))
      .limit(1);

    return row?.isSuperuser === true || row?.permissionName === Permission.AnilistSync;
  }

  async findBookState(userId: number, bookId: number): Promise<AnilistBookState | undefined> {
    return this.db.query.anilistBookState.findFirst({
      where: and(eq(schema.anilistBookState.userId, userId), eq(schema.anilistBookState.bookId, bookId)),
    });
  }

  async upsertBookState(data: NewAnilistBookState): Promise<AnilistBookState> {
    const [row] = await this.db
      .insert(schema.anilistBookState)
      .values(data)
      .onConflictDoUpdate({
        target: [schema.anilistBookState.userId, schema.anilistBookState.bookId],
        set: { ...data, updatedAt: new Date() },
      })
      .returning();
    return row!;
  }

  async deleteBookState(userId: number, bookId: number): Promise<void> {
    await this.db.delete(schema.anilistBookState).where(and(eq(schema.anilistBookState.userId, userId), eq(schema.anilistBookState.bookId, bookId)));
  }

  async setBookSyncEnabled(userId: number, bookId: number, syncEnabled: boolean): Promise<AnilistBookState | undefined> {
    const [row] = await this.db
      .update(schema.anilistBookState)
      .set({ syncEnabled, updatedAt: new Date() })
      .where(and(eq(schema.anilistBookState.userId, userId), eq(schema.anilistBookState.bookId, bookId)))
      .returning();
    return row;
  }

  async findBookSyncData(userId: number, bookId: number): Promise<AnilistBookSyncData | null> {
    const [row] = await this.db
      .select({
        bookId: schema.books.id,
        libraryId: schema.books.libraryId,
        title: schema.bookMetadata.title,
        seriesId: schema.bookSeriesMemberships.seriesId,
        seriesIndex: schema.bookSeriesMemberships.seriesIndex,
        seriesUnit: schema.bookSeriesMemberships.seriesUnit,
        status: sql<ReadStatus>`coalesce(${schema.userBookStatus.status}, 'unread')`,
        ratingExact: schema.userBookRatings.ratingExact,
        syncEnabled: sql<boolean>`true`,
      })
      .from(schema.books)
      .leftJoin(schema.bookMetadata, eq(schema.bookMetadata.bookId, schema.books.id))
      .leftJoin(
        schema.bookSeriesMemberships,
        and(eq(schema.bookSeriesMemberships.bookId, schema.books.id), eq(schema.bookSeriesMemberships.displayOrder, 0)),
      )
      .leftJoin(schema.userBookStatus, and(eq(schema.userBookStatus.bookId, schema.books.id), eq(schema.userBookStatus.userId, userId)))
      .leftJoin(schema.userBookRatings, and(eq(schema.userBookRatings.bookId, schema.books.id), eq(schema.userBookRatings.userId, userId)))
      .where(eq(schema.books.id, bookId))
      .limit(1);

    return (row as AnilistBookSyncData | undefined) ?? null;
  }

  async findLinkedBooksForMedia(userId: number, mediaId: number): Promise<AnilistBookSyncData[]> {
    const rows = await this.db
      .select({
        bookId: schema.books.id,
        libraryId: schema.books.libraryId,
        title: schema.bookMetadata.title,
        seriesId: schema.bookSeriesMemberships.seriesId,
        seriesIndex: schema.bookSeriesMemberships.seriesIndex,
        seriesUnit: schema.bookSeriesMemberships.seriesUnit,
        status: sql<ReadStatus>`coalesce(${schema.userBookStatus.status}, 'unread')`,
        ratingExact: schema.userBookRatings.ratingExact,
        syncEnabled: schema.anilistBookState.syncEnabled,
      })
      .from(schema.anilistBookState)
      .innerJoin(schema.books, eq(schema.books.id, schema.anilistBookState.bookId))
      .leftJoin(schema.bookMetadata, eq(schema.bookMetadata.bookId, schema.books.id))
      .leftJoin(
        schema.bookSeriesMemberships,
        and(eq(schema.bookSeriesMemberships.bookId, schema.books.id), eq(schema.bookSeriesMemberships.displayOrder, 0)),
      )
      .leftJoin(schema.userBookStatus, and(eq(schema.userBookStatus.bookId, schema.books.id), eq(schema.userBookStatus.userId, userId)))
      .leftJoin(schema.userBookRatings, and(eq(schema.userBookRatings.bookId, schema.books.id), eq(schema.userBookRatings.userId, userId)))
      .where(and(eq(schema.anilistBookState.userId, userId), eq(schema.anilistBookState.mediaId, mediaId)))
      .orderBy(asc(schema.books.id));

    return rows as AnilistBookSyncData[];
  }

  async listLinkedBooks(userId: number): Promise<AnilistLinkedBookRow[]> {
    const rows = await this.db
      .select({
        bookId: schema.anilistBookState.bookId,
        title: schema.bookMetadata.title,
        mediaId: schema.anilistBookState.mediaId,
        mediaTitle: schema.anilistBookState.mediaTitle,
        syncEnabled: schema.anilistBookState.syncEnabled,
        lastSyncedAt: schema.anilistBookState.lastSyncedAt,
        syncError: schema.anilistBookState.syncError,
      })
      .from(schema.anilistBookState)
      .innerJoin(schema.books, eq(schema.books.id, schema.anilistBookState.bookId))
      .leftJoin(schema.bookMetadata, eq(schema.bookMetadata.bookId, schema.books.id))
      .where(eq(schema.anilistBookState.userId, userId))
      .orderBy(asc(schema.anilistBookState.bookId));

    return rows as AnilistLinkedBookRow[];
  }

  async findLinkedMediaIds(userId: number): Promise<number[]> {
    const rows = await this.db
      .selectDistinct({ mediaId: schema.anilistBookState.mediaId })
      .from(schema.anilistBookState)
      .where(and(eq(schema.anilistBookState.userId, userId), eq(schema.anilistBookState.syncEnabled, true)));
    return rows.map((row) => row.mediaId);
  }

  async findBookIdsInSeries(libraryId: number, seriesId: number): Promise<number[]> {
    const rows = await this.db
      .select({ bookId: schema.books.id })
      .from(schema.bookSeriesMemberships)
      .innerJoin(schema.books, eq(schema.books.id, schema.bookSeriesMemberships.bookId))
      .where(and(eq(schema.bookSeriesMemberships.seriesId, seriesId), eq(schema.books.libraryId, libraryId)));
    return rows.map((row) => row.bookId);
  }

  async findBookIdByFileId(bookFileId: number): Promise<number | null> {
    const [row] = await this.db
      .select({ bookId: schema.bookFiles.bookId })
      .from(schema.bookFiles)
      .where(eq(schema.bookFiles.id, bookFileId))
      .limit(1);
    return row?.bookId ?? null;
  }

  async updateLastSyncedAt(userId: number, at: Date): Promise<void> {
    await this.db.update(schema.anilistUserSettings).set({ lastSyncedAt: at }).where(eq(schema.anilistUserSettings.userId, userId));
  }

  async markBookSynced(
    userId: number,
    bookId: number,
    input: {
      status: string;
      progress: number | null;
      progressVolumes: number | null;
      rating: number | null;
    },
  ): Promise<void> {
    await this.db
      .update(schema.anilistBookState)
      .set({
        lastSyncedAt: new Date(),
        lastSyncedStatus: input.status,
        lastSyncedProgress: input.progress,
        lastSyncedProgressVolumes: input.progressVolumes,
        lastSyncedRating: input.rating,
        syncError: null,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.anilistBookState.userId, userId), eq(schema.anilistBookState.bookId, bookId)));
  }

  async markMediaSynced(
    userId: number,
    mediaId: number,
    input: {
      status: string;
      progress: number | null;
      progressVolumes: number | null;
      rating: number | null;
    },
  ): Promise<void> {
    await this.db
      .update(schema.anilistBookState)
      .set({
        lastSyncedAt: new Date(),
        lastSyncedStatus: input.status,
        lastSyncedProgress: input.progress,
        lastSyncedProgressVolumes: input.progressVolumes,
        lastSyncedRating: input.rating,
        syncError: null,
        updatedAt: new Date(),
      })
      .where(
        and(eq(schema.anilistBookState.userId, userId), eq(schema.anilistBookState.mediaId, mediaId), eq(schema.anilistBookState.syncEnabled, true)),
      );
  }

  async markBookSyncError(userId: number, bookId: number, message: string): Promise<void> {
    await this.db
      .update(schema.anilistBookState)
      .set({ syncError: message, updatedAt: new Date() })
      .where(and(eq(schema.anilistBookState.userId, userId), eq(schema.anilistBookState.bookId, bookId)));
  }

  async markMediaSyncError(userId: number, mediaId: number, message: string): Promise<void> {
    await this.db
      .update(schema.anilistBookState)
      .set({ syncError: message, updatedAt: new Date() })
      .where(
        and(eq(schema.anilistBookState.userId, userId), eq(schema.anilistBookState.mediaId, mediaId), eq(schema.anilistBookState.syncEnabled, true)),
      );
  }

  async deleteAllBookStates(userId: number): Promise<void> {
    await this.db.delete(schema.anilistBookState).where(eq(schema.anilistBookState.userId, userId));
  }
}
