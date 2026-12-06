import { Injectable } from '@nestjs/common';

import { ANILIST_MIN_INTERVAL_MS } from './anilist.constants';

@Injectable()
export class AnilistQueueService {
  private readonly lastRequestAt = new Map<number, number>();

  async throttle(userId: number): Promise<void> {
    const last = this.lastRequestAt.get(userId);
    if (last !== undefined) {
      const elapsed = Date.now() - last;
      if (elapsed < ANILIST_MIN_INTERVAL_MS) {
        await new Promise((resolve) => setTimeout(resolve, ANILIST_MIN_INTERVAL_MS - elapsed));
      }
    }
    this.lastRequestAt.set(userId, Date.now());
  }

  resetUser(userId: number): void {
    this.lastRequestAt.delete(userId);
  }
}
