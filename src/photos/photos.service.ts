import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { Brackets, Repository } from 'typeorm';
import { StoragePort } from '../common/storage/storage.port';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { ListPhotosQueryDto } from './dto/list-photos.dto';
import { ListPhotosResponseDto } from './dto/list-photos-response.dto';
import { PhotoResponseDto } from './dto/photo-response.dto';
import { Photo } from './entities/photo.entity';
import { Session } from './entities/session.entity';
import { SessionsCache } from './sessions.cache';
import { PhotoStatus } from './enums/index';
import { EventsService } from '../events/events.service';

type PhotoCursor = {
  createdAt: string;
  id: number;
};

@Injectable()
export class PhotosService {
  private readonly logger = new Logger(PhotosService.name);
  constructor(
    @InjectRepository(Photo)
    private readonly photoRepository: Repository<Photo>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    private readonly cache: SessionsCache,
    private readonly eventsService: EventsService,
    private readonly storage: StoragePort,
  ) { }

  async createStorageUploadUrl(bucket: string, path: string): Promise<string> {
    return this.storage.signUploadUrl(path, bucket);
  }

  getPublicUrl(bucket: string, path: string): string {
    return this.storage.getPublicUrl(path, bucket);
  }

  async listByEventToken(
    eventToken: string,
    query: ListPhotosQueryDto,
  ): Promise<ListPhotosResponseDto> {
    const event = await this.eventsService.findOneByToken(eventToken);
    const limit = query.limit ?? 20;
    const cursor = this.decodeCursor(query.cursor);
    const queryBuilder = this.photoRepository
      .createQueryBuilder('photo')
      .where('photo.eventId = :eventId', { eventId: event.id })
      .orderBy('photo.createdAt', 'DESC')
      .addOrderBy('photo.id', 'DESC')
      // created_at keeps microseconds; a JS Date would cut them to milliseconds.
      .addSelect(
        `to_char(photo.createdAt AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        'cursor_created_at',
      )
      .take(limit + 1);
    if (cursor) {
      queryBuilder.andWhere(
        new Brackets((qb) => {
          qb.where('photo.createdAt < :cursorCreatedAt', {
            cursorCreatedAt: cursor.createdAt,
          }).orWhere(
            'photo.createdAt = :cursorCreatedAt AND photo.id < :cursorId',
            {
              cursorCreatedAt: cursor.createdAt,
              cursorId: cursor.id,
            },
          );
        }),
      );
    }
    const { entities: photos, raw } = await queryBuilder.getRawAndEntities();
    const hasMore = photos.length > limit;
    const pageItems = hasMore ? photos.slice(0, limit) : photos;
    const items = plainToInstance(PhotoResponseDto, pageItems, {
      excludeExtraneousValues: true,
    });
    const lastItem = pageItems[pageItems.length - 1];
    const lastCreatedAt: unknown = raw[pageItems.length - 1]?.cursor_created_at;
    const nextCursor = hasMore && lastItem && typeof lastCreatedAt === 'string'
      ? this.encodeCursor({
        createdAt: lastCreatedAt,
        id: lastItem.id,
      })
      : null;
    return {
      items,
      hasMore,
      nextCursor,
    };
  }

  private decodeCursor(cursor?: string): PhotoCursor | null {
    if (!cursor) {
      return null;
    }
    try {
      const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
      const parsed = JSON.parse(decoded) as Partial<PhotoCursor>;
      // Microseconds since the cursor keeps them; milliseconds for cursors issued before.
      if (
        typeof parsed.createdAt !== 'string'
        || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.(\d{3}|\d{6})Z$/.test(parsed.createdAt)
        || typeof parsed.id !== 'number'
        || !Number.isInteger(parsed.id)
      ) {
        throw new Error('Invalid cursor payload');
      }
      if (Number.isNaN(new Date(parsed.createdAt).getTime())) {
        throw new Error('Invalid cursor date');
      }
      return {
        createdAt: parsed.createdAt,
        id: parsed.id,
      };
    } catch {
      throw new BadRequestException('Invalid cursor');
    }
  }

  private encodeCursor(cursor: PhotoCursor): string {
    return Buffer.from(JSON.stringify(cursor)).toString('base64url');
  }

  async create(dto: {
    eventToken: string;
    storagePath: string;
    publicUrl: string;
  }): Promise<PhotoResponseDto> {
    const event = await this.eventsService.findOneByToken(dto.eventToken);
    const existing = await this.photoRepository.findOne({
      where: { eventId: event.id, storagePath: dto.storagePath },
    });
    if (existing) {
      return plainToInstance(PhotoResponseDto, existing, {
        excludeExtraneousValues: true,
      });
    }
    const consentAt = new Date();
    const entity = this.photoRepository.create({
      eventId: event.id,
      storagePath: dto.storagePath,
      publicUrl: dto.publicUrl,
      consentAt,
    });
    const saved = await this.photoRepository.save(entity);
    return plainToInstance(PhotoResponseDto, saved, {
      excludeExtraneousValues: true,
    });
  }

  /**
   * [TEST ONLY - Remove manually] Seeds N photos (1.jpg to N.jpg) for an event.
   * Use for bulk testing without Bruno's paid Run with Parameters.
   */
  async bulkSeed(dto: {
    eventToken: string;
    storageBase?: string;
    count?: number;
  }): Promise<PhotoResponseDto[]> {
    const storageBase = dto.storageBase ?? 'local/photobooth/event_1';
    const count = dto.count ?? 82;
    const event = await this.eventsService.findOneByToken(dto.eventToken);

    const results: PhotoResponseDto[] = [];
    const consentAt = new Date();

    for (let i = 1; i <= count; i++) {
      const fileName = `${i}.jpg`;
      const storagePath = `${storageBase}/${fileName}`;
      const publicUrl = this.storage.getSeedPublicUrl(storagePath);

      const existing = await this.photoRepository.findOne({
        where: { eventId: event.id, storagePath },
      });
      if (existing) {
        results.push(
          plainToInstance(PhotoResponseDto, existing, {
            excludeExtraneousValues: true,
          }),
        );
        continue;
      }

      const entity = this.photoRepository.create({
        eventId: event.id,
        storagePath,
        publicUrl,
        consentAt,
      });
      const saved = await this.photoRepository.save(entity);
      results.push(
        plainToInstance(PhotoResponseDto, saved, {
          excludeExtraneousValues: true,
        }),
      );
    }

    return results;
  }

  async remove(id: number): Promise<void> {
    const photo = await this.photoRepository.findOne({ where: { id } });
    if (!photo) {
      throw new NotFoundException('Photo not found');
    }

    await this.photoRepository.delete(id);
    await this.removeFromStorage(photo);
    await this.syncSessionAfterPhotoRemoval(photo);
  }

  /**
   * Keeps the session consistent after one of its photos is gone: the cached
   * `photoCount` goes down and, once a completed session has no photos left,
   * the session itself is removed. Active sessions are kept because the cabin
   * may still be uploading into them.
   */
  private async syncSessionAfterPhotoRemoval(photo: Photo): Promise<void> {
    if (!photo.sessionId) {
      return;
    }
    const session = await this.sessionRepository.findOne({
      where: { id: photo.sessionId },
      relations: ['event'],
    });
    if (!session) {
      return;
    }

    const remaining = await this.photoRepository.count({
      where: { sessionId: session.id },
    });

    if (remaining === 0 && session.status === 'complete') {
      await this.sessionRepository.delete(session.id);
    } else if (photo.status === PhotoStatus.READY && session.photoCount > 0) {
      await this.sessionRepository.decrement(
        { id: session.id },
        'photoCount',
        1,
      );
    }

    this.cache.invalidateSession(session.sessionToken);
    if (session.event) {
      this.cache.invalidateGallery(session.event.token);
    }
  }

  /**
   * Best effort: the DB soft delete is the source of truth, so a storage
   * failure is logged (orphan file) instead of failing the request.
   */
  private async removeFromStorage(photo: Photo): Promise<void> {
    const paths = [photo.storagePath, photo.minimizedStoragePath].filter(
      (p): p is string => !!p,
    );
    if (paths.length === 0) {
      return;
    }

    try {
      await this.storage.removeFiles(this.storage.eventsBucket, paths);
    } catch (error) {
      this.logger.error(
        `Failed to remove storage objects for photo ${photo.id}: ${String(error)}`,
      );
    }
  }
}
