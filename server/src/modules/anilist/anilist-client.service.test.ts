import { afterEach, describe, expect, it, vi } from 'vitest';

import { AnilistClientService } from './anilist-client.service';
import type { AnilistQueueService } from './anilist-queue.service';

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    json: () => Promise.resolve(body),
  } as Response;
}

function service() {
  const queue = { throttle: vi.fn().mockResolvedValue(undefined) } as unknown as AnilistQueueService;
  return new AnilistClientService(queue);
}

describe('AnilistClientService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates a token and returns the viewer identity', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(response({ data: { Viewer: { id: 1, name: 'reader', mediaListOptions: { scoreFormat: 'POINT_10' } } } })),
    );

    await expect(service().validateToken(7, 'token')).resolves.toEqual({ username: 'reader', scoreFormat: 'POINT_10' });
  });

  it('maps AniList media search results', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        response({
          data: {
            Page: {
              media: [
                {
                  id: 42,
                  title: { romaji: 'Romaji', english: 'English', native: null },
                  format: 'MANGA',
                  status: 'RELEASING',
                  chapters: 100,
                  volumes: 10,
                  coverImage: { large: 'https://example.test/cover.jpg' },
                  siteUrl: 'https://anilist.co/manga/42',
                },
              ],
            },
          },
        }),
      ),
    );

    await expect(service().searchManga(7, 'token', 'English')).resolves.toEqual([
      {
        id: 42,
        title: 'English',
        format: 'MANGA',
        status: 'RELEASING',
        chapters: 100,
        volumes: 10,
        coverUrl: 'https://example.test/cover.jpg',
        siteUrl: 'https://anilist.co/manga/42',
      },
    ]);
  });

  it('saves an entry and keeps the status AniList reports', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(response({ data: { SaveMediaListEntry: { id: 42, status: 'CURRENT', progress: 3, progressVolumes: 1, score: 8 } } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service().saveEntry(7, 'token', { mediaId: 42, status: 'CURRENT', progress: 3, progressVolumes: 1, score: 8 })).resolves.toEqual({
      id: 42,
      status: 'CURRENT',
      progress: 3,
      progressVolumes: 1,
      score: 8,
    });

    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string) as { variables: Record<string, unknown> };
    expect(body.variables).toMatchObject({ mediaId: 42, status: 'CURRENT', progress: 3, progressVolumes: 1, score: 8 });
  });

  it('throws on a GraphQL error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ errors: [{ message: 'Invalid token' }] })));

    await expect(service().validateToken(7, 'bad-token')).rejects.toThrow('Invalid token');
  });
});
