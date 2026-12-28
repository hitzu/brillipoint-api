import { INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { EventLookupLimiter } from './event-lookup-limiter';
import { EventPhrasesService } from './event-phrases.service';
import { EventThemeService } from './event-theme.service';
import { EventTypeService } from './event-type.service';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { ServiceTypeService } from './service-type.service';

const FOUND = { eventToken: 'ET', sessionToken: null, session: 'not_requested' };

describe('GET /events/lookup limit', () => {
  let app: INestApplication<Server>;
  let now: number;
  const lookupByKey = jest.fn();

  beforeEach(async () => {
    now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    lookupByKey.mockReset().mockImplementation((key: string) =>
      key === 'good' ? Promise.resolve(FOUND) : Promise.reject(new NotFoundException()),
    );
    const module = await Test.createTestingModule({
      controllers: [EventsController],
      providers: [
        EventLookupLimiter,
        { provide: EventsService, useValue: { lookupByKey } },
        { provide: EventTypeService, useValue: { listEventTypes: () => [] } },
        { provide: ServiceTypeService, useValue: {} },
        { provide: EventPhrasesService, useValue: {} },
        { provide: EventThemeService, useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  const lookup = (key: string, ip = '203.0.113.1') =>
    request(app.getHttpServer()).get('/events/lookup').query({ key }).set('CF-Connecting-IP', ip);

  const fail = async (times: number, ip?: string) => {
    for (let i = 0; i < times; i++) await lookup('bad', ip).expect(404);
  };

  it('should answer 429 with Retry-After after 10 failed lookups, even for a valid key', async () => {
    // Arrange
    await fail(10);
    now += 20_000;

    // Act
    const failed = await lookup('bad');
    const valid = await lookup('good');

    // Assert
    expect(failed.status).toBe(429);
    expect(failed.headers['retry-after']).toBe('40');
    expect(valid.status).toBe(429);
    expect(lookupByKey).toHaveBeenCalledTimes(10);
  });

  it('should allow lookups again once the minute ends', async () => {
    // Arrange
    await fail(10);
    await lookup('good').expect(429);

    // Act
    now += 60_000;

    // Assert
    await lookup('good').expect(200, FOUND);
    await fail(10);
    await lookup('bad').expect(429);
  });

  it('should not count successful or invalid lookups', async () => {
    // Arrange
    await fail(9);

    // Act and assert
    for (let i = 0; i < 100; i++) await lookup('good').expect(200, FOUND);
    lookupByKey.mockRejectedValueOnce(new Error('database down'));
    await lookup('bad').expect(500);
    await lookup('bad').expect(404);
    await lookup('good').expect(429);
  });

  it('should count each client IP separately and ignore X-Forwarded-For', async () => {
    // Arrange
    await fail(10, '203.0.113.1');

    // Act and assert
    await lookup('good', '203.0.113.2').expect(200);
    await lookup('good', '203.0.113.1').set('X-Forwarded-For', '198.51.100.9').expect(429);
  });

  it('should use the connection IP when the proxy header is missing', async () => {
    // Arrange
    const direct = (key: string) =>
      request(app.getHttpServer()).get('/events/lookup').query({ key });
    for (let i = 0; i < 10; i++) await direct('bad').expect(404);

    // Act and assert
    await direct('good').expect(429);
    await lookup('good').expect(200);
  });

  it('should hold back results from a burst that crosses the limit', async () => {
    // Arrange
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    lookupByKey.mockImplementationOnce(() => gate.then(() => FOUND));
    const slow = lookup('good').then((response) => response);
    while (lookupByKey.mock.calls.length === 0) await new Promise((r) => setImmediate(r));

    // Act
    await fail(10);
    release();

    // Assert
    expect((await slow).status).toBe(429);
  });

  it('should not limit other event routes', async () => {
    // Arrange
    await fail(10);

    // Act and assert
    await request(app.getHttpServer())
      .get('/events/types')
      .set('CF-Connecting-IP', '203.0.113.1')
      .expect(200);
  });
});
