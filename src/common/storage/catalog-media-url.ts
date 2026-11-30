import { Logger } from '@nestjs/common';
import { Transform } from 'class-transformer';

import type { StoragePort } from './storage.port';

const logger = new Logger('CatalogMediaUrl');
let storage: Pick<StoragePort, 'getPublicUrl'> | undefined;
let warned = false;

/**
 * Path-first media URL for catalog rows (brands, carousels). A stored path wins;
 * the legacy URL column is the fallback while paths are being backfilled.
 *
 * DTOs are built by class-transformer outside Nest's injector, so the storage is
 * bound once at module init instead of injected per call site.
 */
export const CatalogMediaUrl = {
  bind(port: Pick<StoragePort, 'getPublicUrl'>) {
    storage = port;
    warned = false;
  },

  unbind() {
    storage = undefined;
  },

  resolve<T extends string | null>(
    path: string | null | undefined,
    legacyUrl: T,
  ): string | T {
    if (!path || !storage) return legacyUrl;
    try {
      return storage.getPublicUrl(path);
    } catch (error) {
      // Once, so a misconfigured provider is visible without flooding reads.
      if (!warned) {
        warned = true;
        logger.warn(
          `Cannot build a public media URL, serving legacy URLs: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
      return legacyUrl;
    }
  },
};

/** Resolves the decorated URL property from `pathField` on the source row. */
export function ResolveMediaUrl(pathField: string): PropertyDecorator {
  return Transform(
    ({ value, obj }) =>
      CatalogMediaUrl.resolve(
        (obj as Record<string, unknown>)[pathField] as string | null,
        value,
      ),
    { toClassOnly: true },
  );
}
