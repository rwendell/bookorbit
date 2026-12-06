import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AnilistSettingsService } from './anilist-settings.service';
import type { AnilistClientService } from './anilist-client.service';
import type { AnilistRepository } from './anilist.repository';

describe('AnilistSettingsService', () => {
  const repo = {
    findSettings: vi.fn(),
    upsertSettings: vi.fn(),
    deleteSettings: vi.fn(),
    deleteAllBookStates: vi.fn(),
    userHasAnilistSyncPermission: vi.fn(),
  };
  const client = {
    validateToken: vi.fn(),
  };

  let service: AnilistSettingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    repo.userHasAnilistSyncPermission.mockResolvedValue(true);
    repo.findSettings.mockResolvedValue(undefined);
    repo.upsertSettings.mockImplementation((_userId: number, data: Record<string, unknown>) =>
      Promise.resolve({ id: 1, userId: 7, enabled: true, ...data }),
    );
    service = new AnilistSettingsService(repo as unknown as AnilistRepository, client as unknown as AnilistClientService);
  });

  it('validates a new token and stores the viewer identity with it', async () => {
    client.validateToken.mockResolvedValue({ username: 'reader', scoreFormat: 'POINT_10' });

    await service.upsertSettings(7, { accessToken: ' token ' });

    expect(client.validateToken).toHaveBeenCalledWith(7, 'token');
    expect(repo.upsertSettings).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ accessToken: 'token', anilistUsername: 'reader', scoreFormat: 'POINT_10' }),
    );
  });

  it('refuses a token AniList rejects', async () => {
    client.validateToken.mockResolvedValue(null);

    await expect(service.upsertSettings(7, { accessToken: 'bad' })).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.upsertSettings).not.toHaveBeenCalled();
  });

  it('reports permission and connection state', async () => {
    repo.findSettings.mockResolvedValue({
      accessToken: 'token',
      anilistUsername: 'reader',
      scoreFormat: 'POINT_10',
      enabled: true,
      autoSyncOnStatusChange: true,
      autoSyncOnProgressUpdate: false,
      autoSyncOnRatingChange: true,
      lastSyncedAt: null,
    });

    await expect(service.getSettings(7)).resolves.toMatchObject({
      connected: true,
      username: 'reader',
      effectiveEnabled: true,
      autoSyncOnProgressUpdate: false,
      disabledReason: null,
    });
  });

  it('reports a missing permission before a missing token', async () => {
    repo.userHasAnilistSyncPermission.mockResolvedValue(false);

    await expect(service.getSettings(7)).resolves.toMatchObject({
      connected: false,
      effectiveEnabled: false,
      disabledReason: 'permission_denied',
    });
  });

  it('removes book links before disconnecting', async () => {
    repo.findSettings.mockResolvedValue({ accessToken: 'token' });

    await service.disconnectUser(7);

    expect(repo.deleteAllBookStates).toHaveBeenCalledWith(7);
    expect(repo.deleteSettings).toHaveBeenCalledWith(7);
  });
});
