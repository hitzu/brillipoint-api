import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron } from '@nestjs/schedule';
import { Repository } from 'typeorm';

import { EventsService } from '../events/events.service';
import { StoragePort } from '../common/storage/storage.port';
import { Photo } from '../photos/entities/photo.entity';
import { PhotoStatus } from '../photos/enums';
import { Session } from '../photos/entities/session.entity';
import { SessionsCache } from '../photos/sessions.cache';

@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    @InjectRepository(Photo)
    private readonly photoRepository: Repository<Photo>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    private readonly eventsService: EventsService,
    private readonly storage: StoragePort,
    private readonly cache: SessionsCache,
  ) { }

  @Cron('*/5 * * * *')
  async reconcile(): Promise<{ reconciled: number }> {
    const activeEvent = await this.eventsService.findActive();
    if (!activeEvent) return { reconciled: 0 };

    const bucket = this.storage.eventsBucket;

    const storedFiles = new Set(
      await this.storage.listFiles(bucket, `photobooth/${activeEvent.id}`),
    );

    if (storedFiles.size === 0) return { reconciled: 0 };

    const processingPhotos = await this.photoRepository.find({
      where: { eventId: activeEvent.id, status: PhotoStatus.PROCESSING },
    });

    let reconciled = 0;
    let shouldInvalidateGallery = false;

    for (const photo of processingPhotos) {
      if (!storedFiles.has(photo.storagePath)) continue;

      photo.publicUrl = this.storage.getPublicUrl(photo.storagePath, bucket);
      photo.status = PhotoStatus.READY;
      await this.photoRepository.save(photo);

      if (photo.sessionId) {
        await this.sessionRepository.increment(
          { id: photo.sessionId },
          'photoCount',
          1,
        );
        const session = await this.sessionRepository.findOne({
          where: { id: photo.sessionId },
        });
        if (session) {
          this.cache.invalidateSession(session.sessionToken);

          if (session.status === 'complete') {
            shouldInvalidateGallery = true;
          }
        }
      }

      reconciled++;
    }

    if (shouldInvalidateGallery) {
      this.cache.invalidateGallery(activeEvent.token);
    }

    if (reconciled > 0) {
      this.logger.log(`Reconciled ${reconciled} photos for event ${activeEvent.id}`);
    }

    return { reconciled };
  }
}
