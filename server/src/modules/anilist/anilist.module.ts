import { Module } from '@nestjs/common';

import { AchievementModule } from '../achievement/achievement.module';
import { BookModule } from '../book/book.module';
import { AnilistAutoSyncSchedulerService } from './anilist-auto-sync-scheduler.service';
import { AnilistClientService } from './anilist-client.service';
import { AnilistController } from './anilist.controller';
import { AnilistEventListener } from './anilist-event-listener.service';
import { AnilistQueueService } from './anilist-queue.service';
import { AnilistRepository } from './anilist.repository';
import { AnilistSettingsService } from './anilist-settings.service';
import { AnilistSyncService } from './anilist-sync.service';

@Module({
  imports: [AchievementModule, BookModule],
  controllers: [AnilistController],
  providers: [
    AnilistQueueService,
    AnilistClientService,
    AnilistRepository,
    AnilistSettingsService,
    AnilistSyncService,
    AnilistAutoSyncSchedulerService,
    AnilistEventListener,
  ],
  exports: [AnilistSyncService, AnilistSettingsService],
})
export class AnilistModule {}
