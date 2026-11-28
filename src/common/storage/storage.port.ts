export type SignedStorageUpload = { signedUrl: string; token?: string };

/** File storage available to application services. */
export abstract class StoragePort {
  abstract readonly bucket: string;
  abstract readonly eventsBucket: string;
  abstract readonly privateBucket: string;

  abstract getPublicUrl(path: string, bucket?: string): string;
  abstract createSignedReadUrl(input: {
    path: string;
    expiresIn: number;
    bucket?: string;
  }): Promise<string>;
  abstract createSignedUploadUrl(
    path: string,
    bucket?: string,
  ): Promise<SignedStorageUpload>;
  abstract listFiles(bucket: string, prefix: string): Promise<string[]>;
  abstract removeFiles(bucket: string, paths: string[]): Promise<void>;
  abstract sanitizeFileName(fileName: string): string;
}
