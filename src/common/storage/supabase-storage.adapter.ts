import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from '@supabase/supabase-js';

import { EXCEPTION_RESPONSE } from '../../config/errors/exception-response.config';
import { resolveEventsBucket } from './storage.config';
import { StoragePort } from './storage.port';

class MissingSupabaseStorageConfig extends InternalServerErrorException {
  constructor() {
    super('Supabase storage is not configured');
  }
}

@Injectable()
export class SupabaseStorageAdapter extends StoragePort {
  private _client: ReturnType<typeof createClient> | undefined;

  constructor(private readonly configService: ConfigService) {
    super();
  }

  private get client() {
    if (this._client) {
      return this._client;
    }

    const url = this.configService.get<string>('SUPABASE_URL');
    const serviceKey = this.configService.get<string>(
      'SUPABASE_SERVICE_ROLE_KEY',
    );
    if (!url || !serviceKey) {
      throw new MissingSupabaseStorageConfig();
    }

    this._client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return this._client;
  }

  private get eventClient() {
    try {
      return this.client;
    } catch (error) {
      if (error instanceof MissingSupabaseStorageConfig) {
        throw new InternalServerErrorException(
          EXCEPTION_RESPONSE.SUPABASE_STORAGE_NOT_CONFIGURED,
        );
      }
      throw error;
    }
  }

  get bucket(): string {
    return (
      this.configService.get<string>('MEDIA_STORAGE_ASSETS_BUCKET') ||
      this.configService.get<string>('SUPABASE_STORAGE_BUCKET') ||
      'public'
    );
  }

  get eventsBucket(): string {
    return resolveEventsBucket(this.configService);
  }

  /**
   * Private bucket for files that must never be reachable through a public
   * URL (payment receipts). Throws when it is not configured so a missing
   * variable never silently falls back to the public bucket.
   */
  get privateBucket(): string {
    const bucket =
      this.configService.get<string>('MEDIA_STORAGE_PRIVATE_BUCKET') ||
      this.configService.get<string>('STORAGE_PRIVATE_BUCKET');
    if (!bucket) {
      throw new InternalServerErrorException(
        'Private storage bucket is not configured',
      );
    }
    return bucket;
  }

  getPublicUrl(path: string, bucket = this.bucket): string {
    const baseUrl = this.configService.get<string>('SUPABASE_URL');
    if (!baseUrl) {
      throw new InternalServerErrorException(
        EXCEPTION_RESPONSE.SUPABASE_STORAGE_NOT_CONFIGURED,
      );
    }
    return this.publicUrl(baseUrl, `${bucket}/${path}`);
  }

  getSeedPublicUrl(bucketPath: string): string {
    const baseUrl =
      this.configService.get<string>('SUPABASE_URL') ||
      'https://uljzbxuxzknilubykrlw.supabase.co';
    return this.publicUrl(baseUrl, bucketPath);
  }

  private publicUrl(baseUrl: string, bucketPath: string): string {
    return `${baseUrl.replace(/\/$/, '')}/storage/v1/object/public/${bucketPath}`;
  }

  async createSignedReadUrl(input: {
    path: string;
    expiresIn: number;
    bucket?: string;
  }): Promise<string> {
    const { data, error } = await this.client.storage
      .from(input.bucket ?? this.bucket)
      .createSignedUrl(input.path, input.expiresIn);

    if (error || !data?.signedUrl) {
      throw new InternalServerErrorException(
        'Failed to create signed read URL',
      );
    }

    return data.signedUrl;
  }

  async createSignedUploadUrl(
    path: string,
    bucket?: string,
  ): Promise<{ signedUrl: string; token: string }> {
    const { signedUrl, token } = await this.signUpload(
      this.client,
      path,
      bucket ?? this.bucket,
    );
    if (!token) throw this.uploadSigningError();
    return { signedUrl, token };
  }

  async signUploadUrl(path: string, bucket: string): Promise<string> {
    const { signedUrl } = await this.signUpload(this.eventClient, path, bucket);
    return signedUrl;
  }

  private async signUpload(
    client: ReturnType<typeof createClient>,
    path: string,
    bucket: string,
  ) {
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUploadUrl(path);
    if (error || !data?.signedUrl) throw this.uploadSigningError();
    return data;
  }

  private uploadSigningError() {
    return new InternalServerErrorException(
      'Failed to create signed upload URL',
    );
  }

  async listFiles(bucket: string, prefix: string): Promise<string[]> {
    const { data, error } = await this.eventClient.storage
      .from(bucket)
      .list(prefix, { limit: 1000 });
    if (error) return [];
    return (data ?? []).map((file) => `${prefix}/${file.name}`);
  }

  async removeFiles(bucket: string, paths: string[]): Promise<void> {
    const { error } = await this.eventClient.storage.from(bucket).remove(paths);
    if (error) throw error;
  }

  sanitizeFileName(fileName: string): string {
    const trimmed = fileName.trim();
    const noPath = trimmed.replace(/[\\/]/g, '_');
    const safe = noPath.replace(/[^\w.-]+/g, '_');
    return safe.length > 120 ? safe.slice(-120) : safe;
  }
}
