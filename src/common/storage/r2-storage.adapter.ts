import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { resolveEventsBucket } from './storage.config';
import { SignedStorageUpload, StoragePort } from './storage.port';

const UPLOAD_EXPIRES_IN_SECONDS = 60 * 60;

/**
 * Cloudflare R2 through its S3 API. Signing always targets the account S3
 * endpoint; public reads go through the public base URL (r2.dev or the media
 * domain), which only ever serves the public bucket.
 */
@Injectable()
export class R2StorageAdapter extends StoragePort {
  private _client: S3Client | undefined;

  constructor(private readonly configService: ConfigService) {
    super();
  }

  private get client(): S3Client {
    if (this._client) return this._client;

    const endpoint = this.configService.get<string>('MEDIA_STORAGE_ENDPOINT');
    const accessKeyId = this.configService.get<string>(
      'MEDIA_STORAGE_ACCESS_KEY_ID',
    );
    const secretAccessKey = this.configService.get<string>(
      'MEDIA_STORAGE_SECRET_ACCESS_KEY',
    );
    if (!endpoint || !accessKeyId || !secretAccessKey) {
      throw new InternalServerErrorException('Media storage is not configured');
    }

    this._client = new S3Client({
      region: 'auto',
      forcePathStyle: true,
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    });
    return this._client;
  }

  get bucket(): string {
    return this.configService.get<string>('MEDIA_STORAGE_ASSETS_BUCKET') || '';
  }

  get eventsBucket(): string {
    return (
      this.configService.get<string>('MEDIA_STORAGE_EVENTS_BUCKET') ||
      this.bucket ||
      resolveEventsBucket(this.configService)
    );
  }

  /** Never falls back to the public bucket: receipts must stay private. */
  get privateBucket(): string {
    const bucket = this.configService.get<string>(
      'MEDIA_STORAGE_PRIVATE_BUCKET',
    );
    if (!bucket) {
      throw new InternalServerErrorException(
        'Private storage bucket is not configured',
      );
    }
    return bucket;
  }

  /** Only the public buckets are reachable through the public base URL. */
  getPublicUrl(path: string, bucket = this.bucket): string {
    if (bucket !== this.bucket && bucket !== this.eventsBucket) {
      throw new InternalServerErrorException(
        'Bucket objects have no public URL',
      );
    }
    return this.publicUrl(path);
  }

  /** Signing is limited to the configured buckets, never a caller-supplied name. */
  private assertKnownBucket(bucket: string): string {
    const known = [
      this.bucket,
      this.eventsBucket,
      this.configService.get<string>('MEDIA_STORAGE_PRIVATE_BUCKET'),
    ];
    if (!bucket || !known.includes(bucket)) {
      throw new InternalServerErrorException('Unknown storage bucket');
    }
    return bucket;
  }

  getSeedPublicUrl(bucketPath: string): string {
    const bucketPrefix = `${this.bucket}/`;
    return this.publicUrl(
      bucketPath.startsWith(bucketPrefix)
        ? bucketPath.slice(bucketPrefix.length)
        : bucketPath,
    );
  }

  private publicUrl(path: string): string {
    const baseUrl = this.configService.get<string>('MEDIA_STORAGE_PUBLIC_URL');
    if (!baseUrl) {
      throw new InternalServerErrorException('Media storage is not configured');
    }
    return `${baseUrl.replace(/\/$/, '')}/${path}`;
  }

  async createSignedReadUrl(input: {
    path: string;
    expiresIn: number;
    bucket?: string;
  }): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.assertKnownBucket(input.bucket ?? this.bucket),
        Key: input.path,
      }),
      { expiresIn: input.expiresIn },
    );
  }

  /** R2 has no upload token; the response carries only the signed URL. */
  async createSignedUploadUrl(
    path: string,
    bucket?: string,
  ): Promise<SignedStorageUpload> {
    return { signedUrl: await this.signUploadUrl(path, bucket ?? this.bucket) };
  }

  async signUploadUrl(path: string, bucket: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.assertKnownBucket(bucket),
        Key: path,
      }),
      { expiresIn: UPLOAD_EXPIRES_IN_SECONDS },
    );
  }

  async listFiles(bucket: string, prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let continuationToken: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        }),
      );
      for (const object of page.Contents ?? []) {
        if (object.Key) keys.push(object.Key);
      }
      continuationToken = page.IsTruncated
        ? page.NextContinuationToken
        : undefined;
    } while (continuationToken);
    return keys;
  }

  async removeFiles(bucket: string, paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    // DeleteObjects accepts at most 1000 keys per request.
    for (let i = 0; i < paths.length; i += 1000) {
      const result = await this.client.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: {
            Objects: paths.slice(i, i + 1000).map((Key) => ({ Key })),
          },
        }),
      );
      if (result.Errors?.length) {
        throw new InternalServerErrorException('Failed to remove files');
      }
    }
  }

  sanitizeFileName(fileName: string): string {
    const trimmed = fileName.trim();
    const noPath = trimmed.replace(/[\\/]/g, '_');
    const safe = noPath.replace(/[^\w.-]+/g, '_');
    return safe.length > 120 ? safe.slice(-120) : safe;
  }
}
