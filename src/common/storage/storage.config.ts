import type { ConfigService } from '@nestjs/config';

export function resolveEventsBucket(
  config: Pick<ConfigService, 'get'>,
): string {
  const bucket = config.get<string>('MEDIA_STORAGE_EVENTS_BUCKET');
  if (bucket) return bucket;

  const stage = (
    config.get<string>('STAGE') ??
    config.get<string>('NODE_ENV') ??
    'local'
  ).toLowerCase();
  return stage === 'production' || stage === 'prod' ? 'prod' : 'local';
}
