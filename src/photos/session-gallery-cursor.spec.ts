import { BadRequestException } from '@nestjs/common';
import { AppDataSource } from '../config/database/data-source';

import {
  decodeSessionGalleryCursor,
  encodeSessionGalleryCursor,
} from './session-gallery-cursor';

describe('session gallery cursor', () => {
  it('round-trips a precise timestamp and numeric session id', () => {
    const timestamp = '2026-12-07T12:00:00.123456Z';

    expect(decodeSessionGalleryCursor(encodeSessionGalleryCursor(timestamp, 42))).toEqual({
      createdAt: timestamp,
      id: 42,
    });
  });

  it('rejects ids above the PostgreSQL integer column range but accepts the maximum id', () => {
    const timestamp = '2026-12-07T12:00:00.123456Z';

    expect(decodeSessionGalleryCursor(encodeSessionGalleryCursor(timestamp, 2_147_483_647)).id)
      .toBe(2_147_483_647);
    expect(() =>
      decodeSessionGalleryCursor(encodeSessionGalleryCursor(timestamp, 2_147_483_648)),
    ).toThrow('Invalid gallery cursor');
  });

  it('rejects malformed and structurally invalid cursors', () => {
    expect(() => decodeSessionGalleryCursor('not-a-cursor')).toThrow(BadRequestException);
    expect(() => decodeSessionGalleryCursor('')).toThrow(BadRequestException);
    expect(() => decodeSessionGalleryCursor('x'.repeat(1025))).toThrow(BadRequestException);
    expect(() => decodeSessionGalleryCursor(Buffer.from('{"createdAt":"2026-12-07","id":0}').toString('base64url')))
      .toThrow(BadRequestException);
    expect(() => decodeSessionGalleryCursor(Buffer.from('{"createdAt":"2026-02-31T12:00:00.123456Z","id":1}').toString('base64url')))
      .toThrow(BadRequestException);
  });

  it('preserves PostgreSQL microseconds across tied keyset boundaries and event filtering', async () => {
    const rows = await AppDataSource.query(
      `WITH fixture(created_at, id, event_id) AS (
         VALUES
           ('2026-12-07T12:00:00.123456Z'::timestamptz, 5, 12),
           ('2026-12-07T12:00:00.123456Z'::timestamptz, 4, 12),
           ('2026-12-07T12:00:00.123455Z'::timestamptz, 9, 12),
           ('2026-12-07T12:00:00.123999Z'::timestamptz, 20, 99)
       )
       SELECT id,
         to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_created_at
       FROM fixture
       WHERE event_id = $1
         AND (created_at < $2::timestamptz OR (created_at = $2::timestamptz AND id < $3))
       ORDER BY created_at DESC, id DESC`,
      [12, '2026-12-07T12:00:00.123456Z', 5],
    );

    expect(rows).toEqual([
      { id: 4, cursor_created_at: '2026-12-07T12:00:00.123456Z' },
      { id: 9, cursor_created_at: '2026-12-07T12:00:00.123455Z' },
    ]);
  });
});
