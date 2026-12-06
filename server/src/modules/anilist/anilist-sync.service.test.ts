import { describe, expect, it } from 'vitest';

import type { AnilistBookSyncData } from './anilist.repository';
import { computeSyncPayload, mapScore, parseSeriesIndex } from './anilist-sync.service';

function book(overrides: Partial<AnilistBookSyncData>): AnilistBookSyncData {
  return {
    bookId: 1,
    libraryId: 1,
    title: 'Book',
    seriesId: 10,
    seriesIndex: '1',
    seriesUnit: 'volume',
    status: 'unread',
    ratingExact: null,
    syncEnabled: true,
    ...overrides,
  };
}

describe('parseSeriesIndex', () => {
  it('accepts whole and decimal series positions', () => {
    expect(parseSeriesIndex('3')).toBe(3);
    expect(parseSeriesIndex('3.5')).toBe(3);
    expect(parseSeriesIndex(null)).toBeNull();
    expect(parseSeriesIndex('nope')).toBeNull();
  });
});

describe('mapScore', () => {
  it('maps a five-star rating into each AniList score format', () => {
    expect(mapScore(4.5, 'POINT_100')).toBe(90);
    expect(mapScore(4.5, 'POINT_10_DECIMAL')).toBe(9);
    expect(mapScore(4.5, 'POINT_10')).toBe(9);
    expect(mapScore(4.5, 'POINT_5')).toBe(5);
    expect(mapScore(4.5, 'POINT_3')).toBe(3);
  });

  it('returns null when there is no rating or score format', () => {
    expect(mapScore(null, 'POINT_10')).toBeNull();
    expect(mapScore(4, null)).toBeNull();
  });
});

describe('computeSyncPayload', () => {
  it('uses volume position for a series of volumes and only counts completed volumes', () => {
    const payload = computeSyncPayload(
      [
        book({ bookId: 1, seriesIndex: '1', status: 'read' }),
        book({ bookId: 2, seriesIndex: '2', status: 'reading' }),
        book({ bookId: 3, seriesIndex: '3', status: 'unread' }),
      ],
      'POINT_10',
    );

    expect(payload).toMatchObject({ status: 'CURRENT', progressVolumes: 1, progress: null });
  });

  it('uses chapter position for a chapter series', () => {
    const payload = computeSyncPayload(
      [
        book({ bookId: 1, seriesIndex: '1', seriesUnit: 'chapter', status: 'read' }),
        book({ bookId: 2, seriesIndex: '2', seriesUnit: 'chapter', status: 'reading' }),
      ],
      null,
    );

    expect(payload).toMatchObject({ status: 'CURRENT', progress: 1, progressVolumes: null });
  });

  it('marks a partially read series current rather than planning', () => {
    const payload = computeSyncPayload(
      [book({ bookId: 1, seriesIndex: '1', status: 'read' }), book({ bookId: 2, seriesIndex: '2', status: 'unread' })],
      null,
    );

    expect(payload).toMatchObject({ status: 'CURRENT', progressVolumes: 1 });
  });

  it('marks the entry completed when every linked book is read', () => {
    const payload = computeSyncPayload(
      [book({ bookId: 1, seriesIndex: '1', status: 'read' }), book({ bookId: 2, seriesIndex: '2', status: 'skimmed' })],
      'POINT_5',
    );

    expect(payload).toMatchObject({ status: 'COMPLETED', progressVolumes: 2 });
  });

  it('averages ratings and maps them to the user score format', () => {
    const payload = computeSyncPayload(
      [book({ bookId: 1, status: 'read', ratingExact: 4 }), book({ bookId: 2, status: 'read', ratingExact: 5 })],
      'POINT_10',
    );

    expect(payload?.score).toBe(9);
  });

  it('ignores books whose sync is turned off', () => {
    const payload = computeSyncPayload(
      [book({ bookId: 1, seriesIndex: '1', status: 'read' }), book({ bookId: 2, seriesIndex: '2', status: 'reading', syncEnabled: false })],
      null,
    );

    expect(payload).toMatchObject({ status: 'COMPLETED', progressVolumes: 1 });
  });

  it('maps paused and dropped books', () => {
    expect(computeSyncPayload([book({ status: 'on_hold' })], null)?.status).toBe('PAUSED');
    expect(computeSyncPayload([book({ status: 'abandoned' })], null)?.status).toBe('DROPPED');
  });

  it('returns null when every linked book is excluded', () => {
    expect(computeSyncPayload([book({ syncEnabled: false })], null)).toBeNull();
  });
});
