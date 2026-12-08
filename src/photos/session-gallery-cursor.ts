import { BadRequestException } from '@nestjs/common';

const MAX_SESSION_ID = 2_147_483_647;

export interface SessionGalleryCursor {
  createdAt: string;
  id: number;
}

export function encodeSessionGalleryCursor(createdAt: string, id: number): string {
  return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString('base64url');
}

export function decodeSessionGalleryCursor(cursor: string): SessionGalleryCursor {
  try {
    if (!cursor || cursor.length > 1024) throw new Error('Invalid cursor length');
    const decoded: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (
      !decoded ||
      typeof decoded !== 'object' ||
      !('createdAt' in decoded) ||
      !('id' in decoded) ||
      typeof decoded.createdAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(decoded.createdAt) ||
      typeof decoded.id !== 'number' ||
      !Number.isSafeInteger(decoded.id) ||
      decoded.id < 1 ||
      decoded.id > MAX_SESSION_ID
    ) {
      throw new Error('Invalid cursor shape');
    }

    const date = new Date(decoded.createdAt);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString() !== `${decoded.createdAt.slice(0, 23)}Z`
    ) {
      throw new Error('Invalid cursor timestamp');
    }

    return { createdAt: decoded.createdAt, id: decoded.id };
  } catch {
    throw new BadRequestException('Invalid gallery cursor');
  }
}
