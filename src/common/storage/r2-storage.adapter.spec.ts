import type { ConfigService } from '@nestjs/config';

import { InternalServerErrorException } from '@nestjs/common';
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

import { testStoragePort } from '../../../test/contracts/storage-port.contract';
import { R2StorageAdapter } from './r2-storage.adapter';

const baseConfig: Record<string, string> = {
  MEDIA_STORAGE_ENDPOINT: 'https://account123.r2.cloudflarestorage.com',
  MEDIA_STORAGE_ACCESS_KEY_ID: 'test-access-key',
  MEDIA_STORAGE_SECRET_ACCESS_KEY: 'test-secret-key',
  MEDIA_STORAGE_ASSETS_BUCKET: 'brillipoint-public-local',
  MEDIA_STORAGE_PRIVATE_BUCKET: 'brillipoint-private-local',
  MEDIA_STORAGE_PUBLIC_URL: 'https://pub-abc.r2.dev/',
};

function createAdapter(overrides: Record<string, string | undefined> = {}) {
  const values = { ...baseConfig, ...overrides };
  const config = {
    get: (key: string) => values[key],
  } as Pick<ConfigService, 'get'>;
  return new R2StorageAdapter(config as ConfigService);
}

/** In-memory S3 so the shared contract runs without any network. */
function fakeS3() {
  const objects = new Map<string, Set<string>>();
  const send = jest
    .spyOn(S3Client.prototype, 'send')
    .mockImplementation(async (command: unknown) => {
      if (command instanceof PutObjectCommand) {
        const { Bucket, Key } = command.input;
        const keys = objects.get(Bucket as string) ?? new Set<string>();
        keys.add(Key as string);
        objects.set(Bucket as string, keys);
        return {};
      }
      if (command instanceof ListObjectsV2Command) {
        const { Bucket, Prefix } = command.input;
        const keys = [...(objects.get(Bucket as string) ?? [])].filter((key) =>
          key.startsWith(Prefix ?? ''),
        );
        return { Contents: keys.map((Key) => ({ Key })) };
      }
      if (command instanceof DeleteObjectsCommand) {
        const { Bucket, Delete } = command.input;
        for (const { Key } of Delete?.Objects ?? []) {
          objects.get(Bucket as string)?.delete(Key as string);
        }
        return {};
      }
      throw new Error('unexpected command');
    });
  return { objects, send };
}

describe('R2StorageAdapter', () => {
  afterEach(() => jest.restoreAllMocks());

  describe('bucket resolution', () => {
    it('uses the configured public, events and private buckets', () => {
      // Arrange
      const adapter = createAdapter({
        MEDIA_STORAGE_EVENTS_BUCKET: 'brillipoint-public-local',
      });

      // Assert
      expect(adapter.bucket).toBe('brillipoint-public-local');
      expect(adapter.eventsBucket).toBe('brillipoint-public-local');
      expect(adapter.privateBucket).toBe('brillipoint-private-local');
    });

    it('fails when the private bucket is missing instead of using the public one', () => {
      // Arrange
      const adapter = createAdapter({
        MEDIA_STORAGE_PRIVATE_BUCKET: undefined,
      });

      // Act / Assert
      expect(() => adapter.privateBucket).toThrow(InternalServerErrorException);
    });
  });

  describe('public URLs', () => {
    it('builds them from the public base URL without the bucket name', () => {
      // Arrange
      const adapter = createAdapter();

      // Act
      const url = adapter.getPublicUrl('events/a/photo.jpg');

      // Assert
      expect(url).toBe('https://pub-abc.r2.dev/events/a/photo.jpg');
    });

    it('never builds a public URL for the private bucket', () => {
      // Arrange
      const adapter = createAdapter();

      // Act / Assert
      expect(() =>
        adapter.getPublicUrl('receipt.pdf', adapter.privateBucket),
      ).toThrow(InternalServerErrorException);
    });

    it('fails when the public base URL is not configured', () => {
      // Arrange
      const adapter = createAdapter({ MEDIA_STORAGE_PUBLIC_URL: undefined });

      // Act / Assert
      expect(() => adapter.getPublicUrl('a.jpg')).toThrow(
        InternalServerErrorException,
      );
    });

    it('strips the bucket prefix from seed paths', () => {
      // Arrange
      const adapter = createAdapter();

      // Act
      const url = adapter.getSeedPublicUrl('brillipoint-public-local/a/b.jpg');

      // Assert
      expect(url).toBe('https://pub-abc.r2.dev/a/b.jpg');
    });
  });

  describe('signed URLs', () => {
    it('signs reads against the account S3 endpoint and private bucket', async () => {
      // Arrange
      const adapter = createAdapter();

      // Act
      const signed = new URL(
        await adapter.createSignedReadUrl({
          path: 'receipts/1.pdf',
          expiresIn: 60,
          bucket: adapter.privateBucket,
        }),
      );

      // Assert
      expect(signed.origin).toBe('https://account123.r2.cloudflarestorage.com');
      expect(signed.pathname).toBe('/brillipoint-private-local/receipts/1.pdf');
      expect(signed.searchParams.get('X-Amz-Expires')).toBe('60');
      expect(signed.searchParams.get('X-Amz-Signature')).toBeTruthy();
    });

    it('signs uploads without fabricating a provider token', async () => {
      // Arrange
      const adapter = createAdapter();

      // Act
      const result = await adapter.createSignedUploadUrl('a/b.jpg');

      // Assert
      expect(new URL(result.signedUrl).pathname).toBe(
        '/brillipoint-public-local/a/b.jpg',
      );
      expect(result.token).toBeUndefined();
    });

    it('fails with a configuration error when credentials are missing', async () => {
      // Arrange
      const adapter = createAdapter({ MEDIA_STORAGE_ACCESS_KEY_ID: undefined });

      // Act / Assert
      await expect(adapter.createSignedUploadUrl('a.jpg')).rejects.toThrow(
        InternalServerErrorException,
      );
    });
  });

  describe('file names', () => {
    it('sanitizes names like the Supabase adapter', () => {
      // Arrange
      const adapter = createAdapter();

      // Act / Assert
      expect(adapter.sanitizeFileName(' a/b c.jpg ')).toBe('a_b_c.jpg');
    });
  });

  describe('bucket allow-list', () => {
    it('refuses public URLs, signing and listing for unknown buckets', async () => {
      // Arrange
      const adapter = createAdapter();

      // Act / Assert
      expect(() => adapter.getPublicUrl('a.jpg', 'other-bucket')).toThrow(
        InternalServerErrorException,
      );
      await expect(
        adapter.signUploadUrl('a.jpg', 'other-bucket'),
      ).rejects.toThrow(InternalServerErrorException);
      await expect(
        adapter.createSignedReadUrl({ path: 'a', expiresIn: 60, bucket: 'x' }),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('refuses the public URL of any bucket when the private one is unset', () => {
      // Arrange
      const adapter = createAdapter({
        MEDIA_STORAGE_PRIVATE_BUCKET: undefined,
      });

      // Act / Assert
      expect(() =>
        adapter.getPublicUrl('a.jpg', 'brillipoint-private'),
      ).toThrow(InternalServerErrorException);
    });
  });

  describe('paging and partial failures', () => {
    it('lists every page of a truncated listing', async () => {
      // Arrange
      const adapter = createAdapter();
      const send = jest
        .spyOn(S3Client.prototype, 'send')
        .mockImplementationOnce(async () => ({
          Contents: [{ Key: 'p/1.jpg' }],
          IsTruncated: true,
          NextContinuationToken: 'next',
        }))
        .mockImplementationOnce(async () => ({
          Contents: [{ Key: 'p/2.jpg' }],
          IsTruncated: false,
        }));

      // Act
      const keys = await adapter.listFiles(adapter.eventsBucket, 'p');

      // Assert
      expect(keys).toEqual(['p/1.jpg', 'p/2.jpg']);
      expect(send).toHaveBeenCalledTimes(2);
      expect(
        (send.mock.calls[1][0] as ListObjectsV2Command).input.ContinuationToken,
      ).toBe('next');
    });

    it('deletes in batches of 1000 keys', async () => {
      // Arrange
      const adapter = createAdapter();
      const send = jest
        .spyOn(S3Client.prototype, 'send')
        .mockResolvedValue({} as never);
      const paths = Array.from({ length: 1500 }, (_, i) => `p/${i}.jpg`);

      // Act
      await adapter.removeFiles(adapter.eventsBucket, paths);

      // Assert
      const sizes = send.mock.calls.map(
        ([command]) =>
          (command as DeleteObjectsCommand).input.Delete?.Objects?.length,
      );
      expect(sizes).toEqual([1000, 500]);
    });

    it('does not call the provider when there is nothing to delete', async () => {
      // Arrange
      const adapter = createAdapter();
      const send = jest.spyOn(S3Client.prototype, 'send');

      // Act
      await adapter.removeFiles(adapter.eventsBucket, []);

      // Assert
      expect(send).not.toHaveBeenCalled();
    });

    it('fails when the provider reports per-key delete errors', async () => {
      // Arrange
      const adapter = createAdapter();
      jest.spyOn(S3Client.prototype, 'send').mockResolvedValue({
        Errors: [{ Key: 'p/1.jpg', Code: 'AccessDenied' }],
      } as never);

      // Act / Assert
      await expect(
        adapter.removeFiles(adapter.eventsBucket, ['p/1.jpg']),
      ).rejects.toThrow(InternalServerErrorException);
    });
  });

  testStoragePort(() => {
    const { send } = fakeS3();
    const port = createAdapter({
      MEDIA_STORAGE_EVENTS_BUCKET: 'events-bucket',
    });
    return {
      port,
      putEventObject: async (path: string) => {
        await new S3Client({ region: 'auto' }).send(
          new PutObjectCommand({
            Bucket: port.eventsBucket,
            Key: path,
            Body: 'x',
          }),
        );
        expect(send).toHaveBeenCalled();
      },
    };
  });
});
