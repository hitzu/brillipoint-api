import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PinoLogger } from 'nestjs-pino';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import { Booking } from '../bookings/entities/booking.entity';
import { Contract } from '../contracts/entities/contract.entity';
import { GALLERY_VISIBILITY } from './constants/gallery_visibility.enum';
import { EventTheme } from './entities/event-themes.entity';
import { Event } from './entities/event.entity';
import { EventThemeService } from './event-theme.service';
import { EventsService } from './events.service';
import { EventFactory } from '../../test/factories/events/event.factory';
import { SessionFactory } from '../../test/factories/photos/session.factory';
import { NotFoundException } from '@nestjs/common';
import { Session } from '../photos/entities/session.entity';

describe('EventsService lookupByKey', () => {
  let service: EventsService;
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
        EventsService,
        EventThemeService,
        { provide: getRepositoryToken(Event), useValue: TestDataSource.getRepository(Event) },
        { provide: getRepositoryToken(Booking), useValue: TestDataSource.getRepository(Booking) },
        {
          provide: getRepositoryToken(EventTheme),
          useValue: TestDataSource.getRepository(EventTheme),
        },
        { provide: getRepositoryToken(Contract), useValue: TestDataSource.getRepository(Contract) },
        { provide: PinoLogger, useValue: loggerMock },
      ],
    }).compile();

    service = module.get(EventsService);
    eventFactory = new EventFactory(TestDataSource);
    sessionFactory = new SessionFactory(TestDataSource);
  });

  it('should find a private event ignoring case and surrounding spaces', async () => {
    // Arrange
    const event = await eventFactory.create({ key: 'Boda-Ana-2026' });

    // Act
    const result = await service.lookupByKey('  boda-ANA-2026 ');

    // Assert
    expect(result).toEqual({ eventToken: event.token, sessionToken: null, session: 'not_requested' });
  });

  it('should answer 404 for a key that does not exist', async () => {
    // Act
    const lookup = service.lookupByKey('no-existe');

    // Assert
    await expect(lookup).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should answer the same 404 for a public event', async () => {
    // Arrange
    await eventFactory.create({ key: 'expo-2026', galleryVisibility: GALLERY_VISIBILITY.PUBLIC });

    // Act
    const lookup = service.lookupByKey('expo-2026');

    // Assert
    await expect(lookup).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should answer 404 when the key matches two events that differ only in case', async () => {
    // Arrange
    await eventFactory.create({ key: 'Fiesta' });
    await eventFactory.create({ key: 'fiesta' });

    // Act
    const lookup = service.lookupByKey('FIESTA');

    // Assert
    await expect(lookup).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should return the session token when the number matches one session', async () => {
    // Arrange
    const event = await eventFactory.create({ key: 'boda-1' });
    const session = await sessionFactory.create({ eventId: event.id, sessionNumber: 23 });
    await sessionFactory.create({ eventId: event.id, sessionNumber: 24 });

    // Act
    const result = await service.lookupByKey('boda-1', 23);

    // Assert
    expect(result).toEqual({
      eventToken: event.token,
      sessionToken: session.sessionToken,
      session: 'found',
    });
  });

  it('should report not_found when no session of the event has that number', async () => {
    // Arrange
    const event = await eventFactory.create({ key: 'boda-2' });
    const other = await eventFactory.create({ key: 'boda-3' });
    await sessionFactory.create({ eventId: other.id, sessionNumber: 7 });

    // Act
    const result = await service.lookupByKey('boda-2', 7);

    // Assert
    expect(result).toEqual({ eventToken: event.token, sessionToken: null, session: 'not_found' });
  });

  it('should answer with the event only when the number matches two sessions', async () => {
    // Arrange
    const event = await eventFactory.create({ key: 'boda-4' });
    await sessionFactory.create({ eventId: event.id, sessionNumber: 2 });
    await sessionFactory.create({ eventId: event.id, sessionNumber: 2 });

    // Act
    const result = await service.lookupByKey('boda-4', 2);

    // Assert
    expect(result).toEqual({ eventToken: event.token, sessionToken: null, session: 'ambiguous' });
  });

  it('should expose nothing beyond the tokens and the session result', async () => {
    // Arrange
    await eventFactory.create({ key: 'boda-5' });

    // Act
    const result = await service.lookupByKey('boda-5');

    // Assert
    expect(Object.keys(result).sort()).toEqual(['eventToken', 'session', 'sessionToken']);
  });
});
