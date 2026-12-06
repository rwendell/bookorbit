import { Injectable, OnModuleInit } from '@nestjs/common';

import {
  ACHIEVEMENT_EVENT_BOOK_PROGRESS_CHANGED,
  ACHIEVEMENT_EVENT_BOOK_RATING_CHANGED,
  ACHIEVEMENT_EVENT_BOOK_STATUS_CHANGED,
  ACHIEVEMENT_EVENT_READING_SESSION_SAVED,
  AUDIOBOOK_PROGRESS_CHANGED_EVENT,
  AchievementEventsService,
  type AudiobookProgressChangedPayload,
  type BookProgressChangedPayload,
  type BookRatingChangedPayload,
  type BookStatusChangedPayload,
  type ReadingSessionSavedPayload,
} from '../achievement/achievement-events.service';
import { AnilistAutoSyncSchedulerService } from './anilist-auto-sync-scheduler.service';

@Injectable()
export class AnilistEventListener implements OnModuleInit {
  constructor(
    private readonly achievementEvents: AchievementEventsService,
    private readonly scheduler: AnilistAutoSyncSchedulerService,
  ) {}

  onModuleInit() {
    this.achievementEvents.on(ACHIEVEMENT_EVENT_BOOK_STATUS_CHANGED, (payload: BookStatusChangedPayload) => {
      this.scheduler.requestSync({ userId: payload.userId, bookId: payload.bookId, reason: 'status' });
    });

    this.achievementEvents.on(ACHIEVEMENT_EVENT_READING_SESSION_SAVED, (payload: ReadingSessionSavedPayload) => {
      this.scheduler.requestSyncForBookFile({ userId: payload.userId, bookFileId: payload.bookFileId, reason: 'progress' });
    });

    this.achievementEvents.on(ACHIEVEMENT_EVENT_BOOK_PROGRESS_CHANGED, (payload: BookProgressChangedPayload) => {
      this.scheduler.requestSync({ userId: payload.userId, bookId: payload.bookId, reason: 'progress' });
    });

    this.achievementEvents.on(AUDIOBOOK_PROGRESS_CHANGED_EVENT, (payload: AudiobookProgressChangedPayload) => {
      this.scheduler.requestSync({ userId: payload.userId, bookId: payload.bookId, reason: 'progress' });
    });

    this.achievementEvents.on(ACHIEVEMENT_EVENT_BOOK_RATING_CHANGED, (payload: BookRatingChangedPayload) => {
      for (const bookId of payload.bookIds) {
        this.scheduler.requestSync({ userId: payload.userId, bookId, reason: 'rating' });
      }
    });
  }
}
