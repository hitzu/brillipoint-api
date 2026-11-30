import type { ConfigService } from '@nestjs/config';

import { randomUUID } from 'crypto';

import { testStoragePort } from '../../../test/contracts/storage-port.contract';
import { R2StorageAdapter } from './r2-storage.adapter';

/**
 * Live check against real R2 buckets. Skipped unless MEDIA_STORAGE_LIVE_R2=1
 * and the MEDIA_STORAGE_* variables are exported in the shell. Use buckets of a
 * non-production stage only: it writes and removes objects under a unique
 * `live-check/<uuid>/` prefix. MEDIA_STORAGE_LIVE_ORIGIN (optional) is the front
 * origin used for the CORS preflight check.
 */
const enabled = process.env.MEDIA_STORAGE_LIVE_R2 === '1';
const describeLive = enabled ? describe : describe.skip;

const REQUIRED = [
  'MEDIA_STORAGE_ENDPOINT',
  'MEDIA_STORAGE_ACCESS_KEY_ID',
  'MEDIA_STORAGE_SECRET_ACCESS_KEY',
  'MEDIA_STORAGE_ASSETS_BUCKET',
  'MEDIA_STORAGE_PRIVATE_BUCKET',
  'MEDIA_STORAGE_PUBLIC_URL',
] as const;

describeLive('R2StorageAdapter (live R2)', () => {
  const prefix = `live-check/${randomUUID()}`;
  const created: Array<{ bucket: string; path: string }> = [];
  let adapter: R2StorageAdapter;

  beforeAll(() => {
    const missing = REQUIRED.filter((name) => !process.env[name]);
    if (missing.length) {
      throw new Error(`Missing live R2 variables: ${missing.join(', ')}`);
    }
    if (/prod/i.test(process.env.MEDIA_STORAGE_ASSETS_BUCKET ?? '')) {
      throw new Error('Refusing to run the live check against a prod bucket');
    }
    const config = {
      get: (key: string) => process.env[key],
    } as Pick<ConfigService, 'get'>;
    adapter = new R2StorageAdapter(config as ConfigService);
  });

  afterAll(async () => {
    for (const { bucket, path } of created) {
      await adapter.removeFiles(bucket, [path]).catch(() => undefined);
    }
  });

  async function put(
    bucket: string,
    name: string,
    contentType: string,
    body: string,
  ) {
    const path = `${prefix}/${name}`;
    const signedUrl = await adapter.signUploadUrl(path, bucket);
    created.push({ bucket, path });
    const res = await fetch(signedUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body,
    });
    return { path, res };
  }

  it('accepts a signed PUT with the Content-Type the clients send', async () => {
    for (const contentType of ['image/jpeg', 'application/octet-stream']) {
      const { res } = await put(
        adapter.bucket,
        `put-${contentType.replace('/', '_')}`,
        contentType,
        'x',
      );
      expect(res.status).toBe(200);
    }
  });

  it('serves a public object through the public base URL', async () => {
    const { path } = await put(
      adapter.bucket,
      'public.txt',
      'text/plain',
      'ok',
    );

    const res = await fetch(adapter.getPublicUrl(path));

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
  });

  it('serves a private object only through a signed GET', async () => {
    const { path } = await put(
      adapter.privateBucket,
      'receipt.pdf',
      'application/pdf',
      'pdf',
    );

    const signed = await fetch(
      await adapter.createSignedReadUrl({
        path,
        expiresIn: 60,
        bucket: adapter.privateBucket,
      }),
    );
    const unsigned = await fetch(
      `${process.env.MEDIA_STORAGE_PUBLIC_URL?.replace(/\/$/, '')}/${path}`,
    );

    expect(signed.status).toBe(200);
    expect(unsigned.status).not.toBe(200);
  });

  it('answers the CORS preflight for the front origin', async () => {
    const origin = process.env.MEDIA_STORAGE_LIVE_ORIGIN;
    if (!origin) return;
    const url = await adapter.signUploadUrl(
      `${prefix}/cors.txt`,
      adapter.bucket,
    );

    const res = await fetch(url, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type',
      },
    });

    expect(res.headers.get('access-control-allow-origin')).toBe(origin);
  });

  testStoragePort(() => ({
    port: adapter,
    putEventObject: async (path: string) => {
      const signedUrl = await adapter.signUploadUrl(path, adapter.eventsBucket);
      created.push({ bucket: adapter.eventsBucket, path });
      const res = await fetch(signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg' },
        body: 'x',
      });
      expect(res.status).toBe(200);
    },
  }));
});
