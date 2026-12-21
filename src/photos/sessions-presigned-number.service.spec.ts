import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PinoLogger } from 'nestjs-pino';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import { Booking } from '../bookings/entities/booking.entity';
import { Contract } from '../contracts/entities/contract.entity';
import { EventTheme } from '../events/entities/event-themes.entity';
import { Event } from '../events/entities/event.entity';
import { EventThemeService } from '../events/event-theme.service';
import { EventsService } from '../events/events.service';
import { EventFactory } from '../../test/factories/events/event.factory';
import { SessionFactory } from '../../test/factories/photos/session.factory';
import { Photo } from './entities/photo.entity';
import { SessionVideo } from './entities/session-video.entity';
import { Session } from './entities/session.entity';
import { PhotosService } from './photos.service';
import { SessionVideosService } from './session-videos.service';
import { SessionsCache } from './sessions.cache';
import { SessionsService } from './sessions.service';

describe('SessionsService presigned upload session number', () => {
  let service: SessionsService;
  let eventFactory: EventFactory;
  let sessionFactory: SessionFactory;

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
        {
          provide: PhotosService,
          useValue: {
            getPublicUrl: jest.fn(),
            createStorageUploadUrl: jest.fn().mockResolvedValue('https://upload.example/signed'),
          },
        },
        { provide: ConfigService, useValue: { get: jest.fn((_key, fallback) => fallback) } },
        { provide: PinoLogger, useValue: loggerMock },
      ],
    }).compile();

    service = module.get(SessionsService);
    eventFactory = new EventFactory(TestDataSource);
    sessionFactory = new SessionFactory(TestDataSource);
  });

  const sessionTokenOf = () => randomUUID();

  it('should store the session number when the presigned upload creates the session', async () => {
    // Arrange
    const event = await eventFactory.create();
    const sessionToken = sessionTokenOf();

    // Act
    await service.getPresignedUploadUrl({
      sessionToken,
      eventToken: event.token,
      mime: 'image/jpeg',
      sessionNumber: 12,
    });

    // Assert
    const saved = await TestDataSource.getRepository(Session).findOneByOrFail({ sessionToken });
    expect(saved.sessionNumber).toBe(12);
  });

  it('should create the session without a number when the app does not send one', async () => {
    // Arrange
    const event = await eventFactory.create();
    const sessionToken = sessionTokenOf();

    // Act
    await service.getPresignedUploadUrl({ sessionToken, eventToken: event.token, mime: 'image/jpeg' });

    // Assert
    const saved = await TestDataSource.getRepository(Session).findOneByOrFail({ sessionToken });
    expect(saved.sessionNumber).toBeNull();
  });

  it('should keep the first number when a retry for the same session sends another one', async () => {
    // Arrange
    const event = await eventFactory.create();
    const sessionToken = sessionTokenOf();
    await service.getPresignedUploadUrl({
      sessionToken,
      eventToken: event.token,
      mime: 'image/jpeg',
      sessionNumber: 3,
    });

    // Act
    await service.getPresignedUploadUrl({
      sessionToken,
      eventToken: event.token,
      mime: 'image/jpeg',
      sessionNumber: 9,
    });

    // Assert
    const saved = await TestDataSource.getRepository(Session).findOneByOrFail({ sessionToken });
    expect(saved.sessionNumber).toBe(3);
  });

  it('should store a session whose number repeats another session of the same event', async () => {
    // Arrange
    const event = await eventFactory.create();
    await sessionFactory.create({ eventId: event.id, sessionNumber: 5 });
    const sessionToken = sessionTokenOf();

    // Act
    await service.getPresignedUploadUrl({
      sessionToken,
      eventToken: event.token,
      mime: 'image/jpeg',
      sessionNumber: 5,
    });

    // Assert
    const sameNumber = await TestDataSource.getRepository(Session).countBy({
      eventId: event.id,
      sessionNumber: 5,
    });
    expect(sameNumber).toBe(2);
  });
});
