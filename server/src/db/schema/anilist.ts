import { boolean, index, integer, pgTable, real, serial, text, timestamp, unique, varchar } from 'drizzle-orm/pg-core';

import { books } from './books';
import { users } from './auth';

export const anilistUserSettings = pgTable('anilist_user_settings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })
    .unique(),
  accessToken: varchar('access_token', { length: 4096 }).notNull(),
  anilistUsername: varchar('anilist_username', { length: 100 }),
  scoreFormat: varchar('score_format', { length: 20 }),
  enabled: boolean('enabled').notNull().default(true),
  autoSyncOnStatusChange: boolean('auto_sync_on_status_change').notNull().default(true),
  autoSyncOnProgressUpdate: boolean('auto_sync_on_progress_update').notNull().default(true),
  autoSyncOnRatingChange: boolean('auto_sync_on_rating_change').notNull().default(true),
  lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdateFn(() => new Date()),
});

export const anilistBookState = pgTable(
  'anilist_book_state',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookId: integer('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    mediaId: integer('media_id').notNull(),
    mediaTitle: varchar('media_title', { length: 500 }),
    mediaChapters: integer('media_chapters'),
    mediaVolumes: integer('media_volumes'),
    syncEnabled: boolean('sync_enabled').notNull().default(true),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    lastSyncedStatus: varchar('last_synced_status', { length: 20 }),
    lastSyncedProgress: integer('last_synced_progress'),
    lastSyncedProgressVolumes: integer('last_synced_progress_volumes'),
    lastSyncedRating: real('last_synced_rating'),
    syncError: text('sync_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdateFn(() => new Date()),
  },
  (t) => [
    unique('anilist_book_state_user_book_uidx').on(t.userId, t.bookId),
    index('anilist_book_state_book_id_idx').on(t.bookId),
    index('anilist_book_state_user_media_idx').on(t.userId, t.mediaId),
  ],
);

export type AnilistUserSetting = typeof anilistUserSettings.$inferSelect;
export type NewAnilistUserSetting = typeof anilistUserSettings.$inferInsert;
export type AnilistBookState = typeof anilistBookState.$inferSelect;
export type NewAnilistBookState = typeof anilistBookState.$inferInsert;
