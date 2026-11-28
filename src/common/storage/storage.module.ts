import { Module } from '@nestjs/common';

import { StoragePort } from './storage.port';
import { SupabaseStorageAdapter } from './supabase-storage.adapter';

@Module({
  providers: [{ provide: StoragePort, useClass: SupabaseStorageAdapter }],
  exports: [StoragePort],
})
export class StorageModule {}
