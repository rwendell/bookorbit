import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AnilistScoreFormat, AnilistSettings, AnilistTokenValidationResult, UpsertAnilistSettingsPayload } from '@bookorbit/types';

import { sanitizeLogValue } from '../../common/utils/log-sanitize.utils';
import { AnilistClientService } from './anilist-client.service';
import { AnilistRepository } from './anilist.repository';

@Injectable()
export class AnilistSettingsService {
  private readonly logger = new Logger(AnilistSettingsService.name);

  constructor(
    private readonly repo: AnilistRepository,
    private readonly client: AnilistClientService,
  ) {}

  async getSettings(userId: number): Promise<AnilistSettings> {
    const [row, hasSyncPermission] = await Promise.all([this.repo.findSettings(userId), this.repo.userHasAnilistSyncPermission(userId)]);
    const connected = Boolean(row?.accessToken);
    const enabled = row?.enabled ?? false;

    return {
      connected,
      username: row?.anilistUsername ?? null,
      scoreFormat: (row?.scoreFormat as AnilistScoreFormat | null) ?? null,
      enabled,
      effectiveEnabled: hasSyncPermission && connected && enabled,
      disabledReason: this.resolveDisabledReason({ hasSyncPermission, connected, enabled }),
      autoSyncOnStatusChange: row?.autoSyncOnStatusChange ?? true,
      autoSyncOnProgressUpdate: row?.autoSyncOnProgressUpdate ?? true,
      autoSyncOnRatingChange: row?.autoSyncOnRatingChange ?? true,
      lastSyncedAt: row?.lastSyncedAt?.toISOString() ?? null,
    };
  }

  async upsertSettings(userId: number, payload: UpsertAnilistSettingsPayload): Promise<AnilistSettings> {
    const existing = await this.repo.findSettings(userId);
    const token = payload.accessToken !== undefined ? this.stripBearerPrefix(payload.accessToken.trim()) : undefined;

    if (token === '') throw new BadRequestException('AniList access token cannot be empty');
    if (!existing && !token) throw new BadRequestException('AniList access token is required to connect');

    const data: Parameters<typeof this.repo.upsertSettings>[1] = {};
    data.accessToken = token ?? existing!.accessToken;
    if (token) {
      const viewer = await this.client.validateToken(userId, token);
      if (!viewer) throw new BadRequestException('AniList rejected this access token');
      data.anilistUsername = viewer.username;
      data.scoreFormat = viewer.scoreFormat;
    }
    if (payload.enabled !== undefined) data.enabled = payload.enabled;
    if (payload.autoSyncOnStatusChange !== undefined) data.autoSyncOnStatusChange = payload.autoSyncOnStatusChange;
    if (payload.autoSyncOnProgressUpdate !== undefined) data.autoSyncOnProgressUpdate = payload.autoSyncOnProgressUpdate;
    if (payload.autoSyncOnRatingChange !== undefined) data.autoSyncOnRatingChange = payload.autoSyncOnRatingChange;

    await this.repo.upsertSettings(userId, data);
    return this.getSettings(userId);
  }

  async disconnectUser(userId: number): Promise<void> {
    const existing = await this.repo.findSettings(userId);
    if (!existing) throw new NotFoundException('AniList integration not configured');
    await this.repo.deleteAllBookStates(userId);
    await this.repo.deleteSettings(userId);
    this.logger.log(`[anilist.disconnect] [end] userId=${userId} - user disconnected`);
  }

  async validateToken(userId: number, token?: string): Promise<AnilistTokenValidationResult> {
    let resolvedToken = this.stripBearerPrefix(token?.trim());
    if (!resolvedToken) {
      const settings = await this.repo.findSettings(userId);
      if (!settings) return { valid: false };
      resolvedToken = settings.accessToken;
    }

    try {
      const viewer = await this.client.validateToken(userId, resolvedToken);
      if (!viewer) return { valid: false };
      return { valid: true, username: viewer.username, ...(viewer.scoreFormat ? { scoreFormat: viewer.scoreFormat } : {}) };
    } catch (err) {
      const error = sanitizeLogValue(err instanceof Error ? err.message : String(err));
      this.logger.warn(`[anilist.validate_token] [fail] userId=${userId} error="${error}" - token validation failed`);
      return { valid: false };
    }
  }

  async saveViewerIdentity(userId: number, username: string, scoreFormat: AnilistScoreFormat | null): Promise<void> {
    await this.repo.upsertSettings(userId, { anilistUsername: username, scoreFormat });
  }

  async getTokenForUser(userId: number): Promise<string | null> {
    const [settings, hasSyncPermission] = await Promise.all([this.repo.findSettings(userId), this.repo.userHasAnilistSyncPermission(userId)]);
    if (!hasSyncPermission) return null;
    if (!settings || !settings.enabled) return null;
    return settings.accessToken;
  }

  async recordSyncedAt(userId: number): Promise<void> {
    await this.repo.updateLastSyncedAt(userId, new Date());
  }

  private stripBearerPrefix(token: string | undefined): string | undefined {
    if (!token) return token;
    const lower = token.toLowerCase();
    return lower.startsWith('bearer ') ? token.slice(7).trim() : token;
  }

  private resolveDisabledReason(input: { hasSyncPermission: boolean; connected: boolean; enabled: boolean }): AnilistSettings['disabledReason'] {
    if (!input.hasSyncPermission) return 'permission_denied';
    if (!input.connected) return 'missing_token';
    if (!input.enabled) return 'user_disabled';
    return null;
  }
}
