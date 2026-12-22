import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PinoLogger } from 'nestjs-pino';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import { Booking } from '../bookings/entities/booking.entity';
import { Contract } from '../contracts/entities/contract.entity';
import { GALLERY_VISIBILITY } from '../events/constants/gallery_visibility.enum';
import { EventTheme } from '../events/entities/event-themes.entity';
import { Event } from '../events/entities/event.entity';
import { EventThemeService } from '../events/event-theme.service';
import { EventsService } from '../events/events.service';
import { EventFactory } from '../../test/factories/events/event.factory';
import { PhotoFactory } from '../../test/factories/photos/photo.factory';
import { SessionFactory } from '../../test/factories/photos/session.factory';
import { Photo } from './entities/photo.entity';
import { SessionVideo } from './entities/session-video.entity';
import { Session } from './entities/session.entity';
import { PhotoStatus } from './enums';
import { PhotosService } from './photos.service';
import { SessionVideosService } from './session-videos.service';
import { SessionsCache } from './sessions.cache';
import { SessionsService } from './sessions.service';

describe('SessionsService gallery visibility', () => {
  let service: SessionsService;
  let cache: SessionsCache;
  let eventFactory: EventFactory;
  let sessionFactory: SessionFactory;
  let photoFactory: PhotoFactory;

  beforeEach(async () => {
    const loggerMock = {
      setContext: jest.fn(),
      error: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      debug: jest.fn(),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionsService,
        SessionVideosService,
        SessionsCache,
        EventsService,
        EventThemeService,
        { provide: getRepositoryToken(Session), useValue: TestDataSource.getRepository(Session) },
        { provide: getRepositoryToken(Photo), useValue: TestDataSource.getRepository(Photo) },
        {
          provide: getRepositoryToken(SessionVideo),
          useValue: TestDataSource.getRepository(SessionVideo),
        },
        { provide: getRepositoryToken(Event), useValue: TestDataSource.getRepository(Event) },
        { provide: getRepositoryToken(Booking), useValue: TestDataSource.getRepository(Booking) },
        {
          provide: getRepositoryToken(EventTheme),
          useValue: TestDataSource.getRepository(EventTheme),
        },
        { provide: getRepositoryToken(Contract), useValue: TestDataSource.getRepository(Contract) },
        // External boundaries: object storage and runtime config.
        { provide: PhotosService, useValue: { getPublicUrl: jest.fn() } },
        { provide: ConfigService, useValue: { get: jest.fn((_key, fallback) => fallback) } },
        { provide: PinoLogger, useValue: loggerMock },
      ],
    }).compile();

    service = module.get(SessionsService);
    cache = module.get(SessionsCache);
    eventFactory = new EventFactory(TestDataSource);
    sessionFactory = new SessionFactory(TestDataSource);
    photoFactory = new PhotoFactory(TestDataSource);
  });

  async function createCompleteSession(event: Event): Promise<Session> {
    const session = await sessionFactory.create({
      eventId: event.id,
      status: 'complete',
      photoCount: 1,
    });
    await photoFactory.create({
      eventId: event.id,
      sessionId: session.id,
      status: PhotoStatus.READY,
      storagePath: `photobooth/${event.id}/photo.jpg`,
      publicUrl: 'https://public.example/photo.jpg',
      minimizedPublicUrl: 'https://public.example/minimized/photo.jpg',
    });
    return session;
  }

  describe('getSession', () => {
    it('should report a private gallery for an event that was never configured', async () => {
      // Arrange
      const event = await eventFactory.create();
      const session = await createCompleteSession(event);

      // Act
      const result = await service.getSession(session.sessionToken);

      // Assert
      expect(result.event.galleryVisibility).toBe(GALLERY_VISIBILITY.PRIVATE);
    });

    it('should report a public gallery when staff configured the event as public', async () => {
      // Arrange
      const event = await eventFactory.create({ galleryVisibility: GALLERY_VISIBILITY.PUBLIC });
      const session = await createCompleteSession(event);

      // Act
      const result = await service.getSession(session.sessionToken);

      // Assert
      expect(result.event.galleryVisibility).toBe(GALLERY_VISIBILITY.PUBLIC);
    });

    it('should keep the event token so the event theme still loads when the gallery is public', async () => {
      // Arrange
      const event = await eventFactory.create({ galleryVisibility: GALLERY_VISIBILITY.PUBLIC });
      const session = await createCompleteSession(event);

      // Act
      const result = await service.getSession(session.sessionToken);

      // Assert
      expect(result.event.eventToken).toBe(event.token);
    });

    it('should leave the event gallery response unchanged for a public event', async () => {
      // Arrange
      const event = await eventFactory.create({ galleryVisibility: GALLERY_VISIBILITY.PUBLIC });
      await createCompleteSession(event);

      // Act
      const result = await service.getGallery(event.token);

      // Assert
      expect(result.event).not.toHaveProperty('galleryVisibility');
    });

    it('should bypass the cached session when the gallery visibility changed after caching', async () => {
      // Arrange
      const event = await eventFactory.create();
      const session = await createCompleteSession(event);
      await service.getSession(session.sessionToken);
      expect(cache.getSession(session.sessionToken)).toBeDefined();
      await TestDataSource.getRepository(Event).update(event.id, {
        galleryVisibility: GALLERY_VISIBILITY.PUBLIC,
      });

      // Act
      const result = await service.getSession(session.sessionToken);

      // Assert
      expect(result.event.galleryVisibility).toBe(GALLERY_VISIBILITY.PUBLIC);
    });
  });
  describe('getSession session number', () => {
    it('should return the number the photobooth assigned to the session', async () => {
      // Arrange
      const event = await eventFactory.create();
      const session = await sessionFactory.create({
        eventId: event.id,
        status: 'complete',
        photoCount: 1,
        sessionNumber: 23,
      });
      await photoFactory.create({
        eventId: event.id,
        sessionId: session.id,
        status: PhotoStatus.READY,
        storagePath: `photobooth/${event.id}/photo.jpg`,
        publicUrl: 'https://public.example/photo.jpg',
        minimizedPublicUrl: 'https://public.example/minimized/photo.jpg',
      });

      // Act
      const result = await service.getSession(session.sessionToken);

      // Assert
      expect(result.sessionNumber).toBe(23);
    });

    it('should return a null number for a session created without one', async () => {
      // Arrange
      const event = await eventFactory.create();
      const session = await createCompleteSession(event);

      // Act
      const result = await service.getSession(session.sessionToken);

      // Assert
      expect(result.sessionNumber).toBeNull();
    });
  });
});
