import { Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { CatalogMediaUrl } from './catalog-media-url';
import { R2StorageAdapter } from './r2-storage.adapter';
import { StoragePort } from './storage.port';
import { SupabaseStorageAdapter } from './supabase-storage.adapter';

@Module({
  providers: [
    SupabaseStorageAdapter,
    R2StorageAdapter,
    {
      provide: StoragePort,
      inject: [ConfigService, SupabaseStorageAdapter, R2StorageAdapter],
      // Supabase stays the default; R2 is an explicit opt-in.
      useFactory: (
        config: ConfigService,
        supabase: SupabaseStorageAdapter,
        r2: R2StorageAdapter,
      ): StoragePort =>
        config.get<string>('MEDIA_STORAGE_PROVIDER') === 'r2' ? r2 : supabase,
    },
  ],
  exports: [StoragePort],
})
export class StorageModule implements OnModuleInit {
  constructor(private readonly storage: StoragePort) {}

  onModuleInit() {
    CatalogMediaUrl.bind(this.storage);
  }
}
