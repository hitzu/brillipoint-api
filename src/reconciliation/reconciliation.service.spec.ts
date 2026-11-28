import { ConfigService } from '@nestjs/config';
import { StoragePort } from '../common/storage/storage.port';
import { SupabaseStorageAdapter } from '../common/storage/supabase-storage.adapter';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { createClient } from '@supabase/supabase-js';
import { PinoLogger } from 'nestjs-pino';

import { EventFactory } from '../../test/factories/events/event.factory';
import { PhotoFactory } from '../../test/factories/photos/photo.factory';
import { SessionFactory } from '../../test/factories/photos/session.factory';
import { Booking } from '../bookings/entities/booking.entity';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import { EventThemeService } from '../events/event-theme.service';
import { Event } from '../events/entities/event.entity';
import { EventTheme } from '../events/entities/event-themes.entity';
import { EventsService } from '../events/events.service';
import { Photo } from '../photos/entities/photo.entity';
import { PhotoStatus } from '../photos/enums';
import { Session } from '../photos/entities/session.entity';
import { SessionsCache } from '../photos/sessions.cache';
import { ReconciliationService } from './reconciliation.service';

jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));

describe('ReconciliationService', () => {
  let service: ReconciliationService;
  let cache: SessionsCache;
  let from: jest.Mock;
  let list: jest.Mock;
  let env: Record<string, string>;

  beforeEach(async () => {
    env = {
      NODE_ENV: 'production',
      STAGE: 'staging',
      SUPABASE_URL: 'https://test.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'synthetic-key',
    };
    list = jest
      .fn()
      .mockResolvedValue({ data: [{ name: 'reconciled.jpg' }], error: null });
    from = jest.fn(() => ({ list }));
    jest.mocked(createClient).mockReturnValue({ storage: { from } } as never);
    const module = await Test.createTestingModule({
      providers: [
        ReconciliationService,
        { provide: StoragePort, useClass: SupabaseStorageAdapter },
        EventsService,
        EventThemeService,
        SessionsCache,
        ...[Photo, Session, Event, Booking, EventTheme].map((entity) => ({
          provide: getRepositoryToken(entity),
          useValue: TestDataSource.getRepository(entity),
        })),
        {
          provide: ConfigService,
          useValue: { get: (key: string) => env[key] },
        },
        { provide: PinoLogger, useValue: { setContext: jest.fn() } },
      ],
    }).compile();

    service = module.get(ReconciliationService);
    cache = module.get(SessionsCache);
  });

  async function arrangePhoto(status: 'active' | 'complete') {
    const event = await new EventFactory(TestDataSource).create({
      serviceStartsAt: new Date(Date.now() - 60_000),
      serviceEndsAt: new Date(Date.now() + 60_000),
    });
    const session = await new SessionFactory(TestDataSource).create({
      eventId: event.id,
      status,
    });
    const photo = await new PhotoFactory(TestDataSource).create({
      eventId: event.id,
      sessionId: session.id,
      status: PhotoStatus.PROCESSING,
      storagePath: `photobooth/${event.id}/reconciled.jpg`,
      publicUrl: null,
    });
    return { event, photo, session };
  }

  it('reconciles files from the configured bucket and persists the resulting URL', async () => {
    // Arrange
    env.MEDIA_STORAGE_EVENTS_BUCKET = 'event-files';
    const { event, photo, session } = await arrangePhoto('complete');

    // Act
    const result = await service.reconcile();

    // Assert
    expect(from).toHaveBeenCalledWith('event-files');
    expect(list).toHaveBeenCalledWith(`photobooth/${event.id}`, {
      limit: 1000,
    });
    expect(result).toEqual({ reconciled: 1 });
    const persisted = await TestDataSource.getRepository(Photo).findOneByOrFail(
      { id: photo.id },
    );
    expect(persisted).toMatchObject({
      status: PhotoStatus.READY,
      publicUrl: `https://test.supabase.co/storage/v1/object/public/event-files/${photo.storagePath}`,
    });
    const persistedSession = await TestDataSource.getRepository(
      Session,
    ).findOneByOrFail({ id: session.id });
    expect(persistedSession.photoCount).toBe(1);
  });

  it('invalidates session and gallery caches when reconciling a complete session', async () => {
    // Arrange
    const { event, session } = await arrangePhoto('complete');
    const invalidateSession = jest.spyOn(cache, 'invalidateSession');
    const invalidateGallery = jest.spyOn(cache, 'invalidateGallery');

    // Act
    await service.reconcile();

    // Assert
    expect(invalidateSession).toHaveBeenCalledWith(session.sessionToken);
    expect(invalidateGallery).toHaveBeenCalledWith(event.token);
  });

  it('keeps the gallery cache when reconciling an active session', async () => {
    // Arrange
    const { session } = await arrangePhoto('active');
    const invalidateSession = jest.spyOn(cache, 'invalidateSession');
    const invalidateGallery = jest.spyOn(cache, 'invalidateGallery');

    // Act
    await service.reconcile();

    // Assert
    expect(invalidateSession).toHaveBeenCalledWith(session.sessionToken);
    expect(invalidateGallery).not.toHaveBeenCalled();
  });
});
