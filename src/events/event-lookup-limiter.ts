import { HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';

const MAX_FAILURES = 10;
const WINDOW_MS = 60_000;

interface FailureWindow {
  failures: number;
  endsAt: number;
}

/**
 * Limits failed event lookups per client IP. Only "not found" answers count, so guests who type
 * the key right never spend the limit; once it is reached, valid keys are blocked too.
 * Counters live in memory: they reset on deploy and assume a single API instance.
 */
@Injectable()
export class EventLookupLimiter {
  // Every window lasts the same, so insertion order is also expiry order.
  private readonly windows = new Map<string, FailureWindow>();

  async run<T>(request: Request, lookup: () => Promise<T>): Promise<T> {
    const ip = this.clientIp(request);
    this.assertAllowed(request, ip);
    try {
      const result = await lookup();
      // Parallel failures may have reached the limit while this lookup was running.
      this.assertAllowed(request, ip);
      return result;
    } catch (error) {
      if (error instanceof NotFoundException) {
        this.assertAllowed(request, ip);
        this.recordFailure(ip);
      }
      throw error;
    }
  }

  // Cloudflare, in front of Render, sets this header and rejects requests that bring their own.
  // X-Forwarded-For is not used because its first value can be forged.
  private clientIp(request: Request): string {
    return request.get('cf-connecting-ip') ?? request.ip ?? 'unknown';
  }

  private assertAllowed(request: Request, ip: string): void {
    const window = this.windows.get(ip);
    const remainingMs = window ? window.endsAt - Date.now() : 0;
    if (!window || remainingMs <= 0 || window.failures < MAX_FAILURES) return;

    request.res?.setHeader('Retry-After', Math.ceil(remainingMs / 1000));
    throw new HttpException(
      EXCEPTION_RESPONSE.EVENT_LOOKUP_LIMIT_REACHED,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private recordFailure(ip: string): void {
    const now = Date.now();
    for (const [key, window] of this.windows) {
      if (window.endsAt > now) break;
      this.windows.delete(key);
    }

    const current = this.windows.get(ip);
    if (current) current.failures += 1;
    else this.windows.set(ip, { failures: 1, endsAt: now + WINDOW_MS });
  }
}
