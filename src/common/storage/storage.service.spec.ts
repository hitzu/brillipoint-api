import type { ConfigService } from '@nestjs/config';

import { InternalServerErrorException } from '@nestjs/common';

import { testStoragePort } from '../../../test/contracts/storage-port.contract';
import { SupabaseStorageAdapter } from './supabase-storage.adapter';
import { EXCEPTION_RESPONSE } from '../../config/errors/exception-response.config';

describe('SupabaseStorageAdapter', () => {
  let service: SupabaseStorageAdapter;

  let configService: Pick<ConfigService, 'get'>;

  let storageCreateSignedUrl: jest.Mock;
  let storageCreateSignedUploadUrl: jest.Mock;
  let storageFrom: jest.Mock;
  let storageList: jest.Mock;
  let storageRemove: jest.Mock;
  let supabaseClient: {
    storage: {
      from: jest.Mock;
    };
  };

  const bucket = 'theme-assets-bucket';
  const baseUrl = 'https://project.supabase.co/';

  beforeEach(() => {
    storageCreateSignedUrl = jest.fn();
    storageCreateSignedUploadUrl = jest.fn();
    storageList = jest.fn();
    storageRemove = jest.fn();
    storageFrom = jest.fn(() => ({
      list: storageList,
      remove: storageRemove,
      createSignedUrl: storageCreateSignedUrl,
      createSignedUploadUrl: storageCreateSignedUploadUrl,
    }));
    supabaseClient = {
      storage: {
        from: storageFrom,
      },
    };

    configService = {
      get: jest.fn((key: string) => {
        if (key === 'SUPABASE_URL') {
          return baseUrl;
        }
        if (key === 'SUPABASE_STORAGE_BUCKET') {
          return bucket;
        }
        if (key === 'SUPABASE_SERVICE_ROLE_KEY') {
          return 'service-role-key';
        }
        return undefined;
      }),
    };

    service = new SupabaseStorageAdapter(configService as ConfigService);

    jest
      .spyOn(service as unknown as { client: unknown }, 'client', 'get')
      .mockReturnValue(supabaseClient);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // ─── bucket ────────────────────────────────────────────────────────────

  describe('bucket', () => {
    it('returns SUPABASE_STORAGE_BUCKET when set', () => {
      // Arrange — configService returns bucket

      // Act
      const result = service.bucket;

      // Assert
      expect(result).toBe(bucket);
    });

    it('falls back to "public" when SUPABASE_STORAGE_BUCKET is unset', () => {
      // Arrange
      (configService.get as jest.Mock).mockImplementation((key: string) => {
        if (key === 'SUPABASE_URL') {
          return baseUrl;
        }
        return undefined;
      });

      // Act
      const result = service.bucket;

      // Assert
      expect(result).toBe('public');
    });
  });

  // ─── privateBucket ─────────────────────────────────────────────────────

  describe('privateBucket', () => {
    it('returns STORAGE_PRIVATE_BUCKET when set', () => {
      (configService.get as jest.Mock).mockImplementation((key: string) =>
        key === 'STORAGE_PRIVATE_BUCKET' ? 'local-priv' : undefined,
      );

      expect(service.privateBucket).toBe('local-priv');
    });

    it('throws instead of falling back to the public bucket when unset', () => {
      expect(() => service.privateBucket).toThrow(
        'Private storage bucket is not configured',
      );
    });
  });

  describe('configured storage roles', () => {
    it('prefers provider-neutral asset configuration over the legacy bucket', () => {
      // Arrange
      (configService.get as jest.Mock).mockImplementation(
        (key: string) =>
          ({
            MEDIA_STORAGE_ASSETS_BUCKET: 'configured-assets',
            SUPABASE_STORAGE_BUCKET: 'legacy-assets',
          })[key],
      );

      // Act
      const result = service.bucket;

      // Assert
      expect(result).toBe('configured-assets');
    });

    it('prefers provider-neutral private configuration over the legacy bucket', () => {
      // Arrange
      (configService.get as jest.Mock).mockImplementation(
        (key: string) =>
          ({
            MEDIA_STORAGE_PRIVATE_BUCKET: 'configured-private',
            STORAGE_PRIVATE_BUCKET: 'legacy-private',
          })[key],
      );

      // Act
      const result = service.privateBucket;

      // Assert
      expect(result).toBe('configured-private');
    });

    it('uses a configured event bucket independent of the stage and asset bucket', () => {
      // Arrange
      (configService.get as jest.Mock).mockImplementation(
        (key: string) =>
          ({ MEDIA_STORAGE_EVENTS_BUCKET: 'configured-events', STAGE: 'prod' })[
            key
          ],
      );

      // Act
      const result = service.eventsBucket;

      // Assert
      expect(result).toBe('configured-events');
    });

    it('uses STAGE before NODE_ENV for the legacy event bucket', () => {
      // Arrange
      (configService.get as jest.Mock).mockImplementation(
        (key: string) => ({ STAGE: 'local', NODE_ENV: 'production' })[key],
      );

      // Act
      const result = service.eventsBucket;

      // Assert
      expect(result).toBe('local');
    });

    it('uses NODE_ENV when STAGE is absent', () => {
      // Arrange
      (configService.get as jest.Mock).mockImplementation((key: string) =>
        key === 'NODE_ENV' ? 'Production' : undefined,
      );

      // Act
      const result = service.eventsBucket;

      // Assert
      expect(result).toBe('prod');
    });
  });

  // ─── getPublicUrl ──────────────────────────────────────────────────────

  describe('getPublicUrl', () => {
    it('builds a public URL using SUPABASE_URL and bucket', () => {
      // Arrange — configService set in beforeEach

      // Act
      const url = service.getPublicUrl('themes/presets/1/logo/file.png');

      // Assert
      expect(url).toBe(
        'https://project.supabase.co/storage/v1/object/public/theme-assets-bucket/themes/presets/1/logo/file.png',
      );
    });

    it('throws InternalServerErrorException when SUPABASE_URL is missing', () => {
      // Arrange
      (configService.get as jest.Mock).mockImplementation((key: string) => {
        if (key === 'SUPABASE_STORAGE_BUCKET') {
          return bucket;
        }
        return undefined;
      });

      // Act + Assert
      expect(() => service.getPublicUrl('some/path.png')).toThrow(
        new InternalServerErrorException(
          EXCEPTION_RESPONSE.SUPABASE_STORAGE_NOT_CONFIGURED,
        ),
      );
    });
  });

  // ─── createSignedReadUrl ───────────────────────────────────────────────

  describe('createSignedReadUrl', () => {
    it('creates a signed read URL', async () => {
      // Arrange
      storageCreateSignedUrl.mockResolvedValue({
        data: { signedUrl: 'https://signed-read-url' },
        error: null,
      });

      // Act
      const result = await service.createSignedReadUrl({
        path: 'themes/presets/1/logo/file.png',
        expiresIn: 60,
      });

      // Assert
      expect(result).toBe('https://signed-read-url');
      expect(storageFrom).toHaveBeenCalledWith(bucket);
      expect(storageCreateSignedUrl).toHaveBeenCalledWith(
        'themes/presets/1/logo/file.png',
        60,
      );
    });

    it('throws when Supabase returns an error', async () => {
      // Arrange
      storageCreateSignedUrl.mockResolvedValue({
        data: null,
        error: { message: 'boom' },
      });

      // Act + Assert
      await expect(
        service.createSignedReadUrl({ path: 'a.png', expiresIn: 60 }),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });

    it('throws when Supabase returns no signedUrl', async () => {
      // Arrange
      storageCreateSignedUrl.mockResolvedValue({ data: {}, error: null });

      // Act + Assert
      await expect(
        service.createSignedReadUrl({ path: 'a.png', expiresIn: 60 }),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  // ─── createSignedUploadUrl ─────────────────────────────────────────────

  describe('createSignedUploadUrl', () => {
    it('creates a signed upload URL for the given path', async () => {
      // Arrange
      storageCreateSignedUploadUrl.mockResolvedValue({
        data: { signedUrl: 'https://signed-upload-url', token: 'upload-token' },
        error: null,
      });

      // Act
      const result = await service.createSignedUploadUrl(
        'themes/presets/1/logo/uuid_file.png',
      );

      // Assert
      expect(result).toEqual({
        signedUrl: 'https://signed-upload-url',
        token: 'upload-token',
      });
      expect(storageFrom).toHaveBeenCalledWith(bucket);
      expect(storageCreateSignedUploadUrl).toHaveBeenCalledWith(
        'themes/presets/1/logo/uuid_file.png',
      );
    });

    it('throws when Supabase returns an error', async () => {
      // Arrange
      storageCreateSignedUploadUrl.mockResolvedValue({
        data: null,
        error: { message: 'boom' },
      });

      // Act + Assert
      await expect(
        service.createSignedUploadUrl('a.png'),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });

    it('throws when Supabase returns missing signedUrl/token', async () => {
      // Arrange
      storageCreateSignedUploadUrl.mockResolvedValue({
        data: { signedUrl: 'https://signed-upload-url' },
        error: null,
      });

      // Act + Assert
      await expect(
        service.createSignedUploadUrl('a.png'),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });

  testStoragePort(() => {
    const objects = new Set<string>();
    storageList.mockImplementation(async (prefix: string) => ({
      data: [...objects]
        .filter((path) => path.startsWith(`${prefix}/`))
        .map((path) => ({ name: path.slice(prefix.length + 1) })),
      error: null,
    }));
    storageRemove.mockImplementation(async (paths: string[]) => {
      for (const path of paths) objects.delete(path);
      return { error: null };
    });
    storageCreateSignedUploadUrl.mockImplementation(async (path: string) => ({
      data: { signedUrl: `https://signed.example/${path}` },
      error: null,
    }));
    return {
      port: service,
      putEventObject: async (path: string) => {
        objects.add(path);
      },
    };
  });

  describe('event object operations', () => {
    it('returns no paths when the provider cannot list a prefix', async () => {
      // Arrange
      storageList.mockResolvedValue({
        data: null,
        error: new Error('offline'),
      });

      // Act
      const result = await service.listFiles('prod', 'photobooth/42');

      // Assert
      expect(result).toEqual([]);
    });

    it('removes the requested paths from the supplied bucket', async () => {
      // Arrange
      const paths = ['photobooth/42/one.jpg', 'photobooth/42/one-min.jpg'];
      storageRemove.mockResolvedValue({ data: [], error: null });

      // Act
      await service.removeFiles('prod', paths);

      // Assert
      expect(storageFrom).toHaveBeenCalledWith('prod');
      expect(storageRemove).toHaveBeenCalledWith(paths);
    });

    it('surfaces removal failures so the caller can log them', async () => {
      // Arrange
      const error = new Error('offline');
      storageRemove.mockResolvedValue({ data: null, error });

      // Act
      const result = service.removeFiles('prod', ['photobooth/42/one.jpg']);

      // Assert
      await expect(result).rejects.toBe(error);
    });
  });

  // ─── sanitizeFileName ──────────────────────────────────────────────────

  describe('sanitizeFileName', () => {
    it('trims, strips path separators and replaces unsafe characters', () => {
      // Arrange
      const input = '  ../evil/..\\path  .png ';

      // Act
      const result = service.sanitizeFileName(input);

      // Assert
      expect(result).toBe('.._evil_.._path_.png');
    });

    it('truncates names longer than 120 characters, keeping the tail', () => {
      // Arrange
      const input = `${'a'.repeat(130)}.png`;

      // Act
      const result = service.sanitizeFileName(input);

      // Assert
      expect(result).toHaveLength(120);
      expect(result.endsWith('.png')).toBe(true);
    });
  });
});
