import { Module } from '@nestjs/common';

import { StoragePort } from './storage.port';
import { SupabaseStorageAdapter } from './supabase-storage.adapter';

@Module({
  providers: [
    SupabaseStorageAdapter,
    { provide: StoragePort, useExisting: SupabaseStorageAdapter },
  ],
  exports: [StoragePort, SupabaseStorageAdapter],
})
export class StorageModule {}
