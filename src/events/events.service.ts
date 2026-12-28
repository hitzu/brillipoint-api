import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { PinoLogger } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { EntityManager, In, QueryFailedError, Repository } from 'typeorm';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { isUniqueViolation } from '../config/errors/exceptions-handler';
import { Booking } from '../bookings/entities/booking.entity';
import { Photo } from '../photos/entities/photo.entity';
import { Session } from '../photos/entities/session.entity';
import { BOOKING_PURPOSE } from '../bookings/constants/booking_purpose.enum';
import { GALLERY_STATUS } from './constants/gallery_status.enum';
import { GALLERY_VISIBILITY } from './constants/gallery_visibility.enum';
import { CreateEventDto } from './dto/create-event.dto';
import { EventLookupResponseDto } from './dto/event-lookup.dto';
import { EventResponseDto } from './dto/event-response.dto';
import { EventV2ResponseDto } from './dto/v2/event-v2-response.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { Event } from './entities/event.entity';
import { EventTheme } from './entities/event-themes.entity';
import { EventThemeService } from './event-theme.service';
import { withThemeWriteLock } from './theme/theme-write-lock';

const PUBLIC_EVENT_FINISHED_AFTER_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    private readonly eventThemeService: EventThemeService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(EventsService.name);
  }

  async create(dto: CreateEventDto): Promise<EventResponseDto> {
    return withThemeWriteLock(this.eventRepository.manager, async (manager) => {
      const events = manager.getRepository(Event);
      if (
        dto.serviceStartsAt != null &&
        dto.serviceEndsAt != null &&
        dto.serviceEndsAt.getTime() <= dto.serviceStartsAt.getTime()
      ) {
        throw new BadRequestException(
          'serviceEndsAt must be after serviceStartsAt',
        );
      }

      const key = dto.key.trim();
      await this.assertKeyAvailable(events, key);
      const existingForContract = await events.findOne({
        where: { contractId: dto.contractId },
      });
      if (existingForContract) {
        throw new ConflictException(
          EXCEPTION_RESPONSE.EVENT_CONTRACT_ALREADY_HAS_EVENT,
        );
      }
      const entity = events.create({
        contractId: dto.contractId,
        key,
        token: randomUUID(),
        eventTypeId: dto.eventTypeId ?? null,
        serviceTypeId: dto.serviceTypeId ?? null,
        honoreesNames: dto.honoreesNames ?? null,
        albumPhrase: dto.albumPhrase ?? null,
        venueName: dto.venueName ?? null,
        serviceLocationUrl: dto.serviceLocationUrl ?? null,
        serviceStartsAt: dto.serviceStartsAt ?? null,
        serviceEndsAt: dto.serviceEndsAt ?? null,
        delegateName: dto.delegateName ?? null,
        galleryVisibility: dto.galleryVisibility ?? GALLERY_VISIBILITY.PRIVATE,
        photoCount: dto.photoCount ?? 2,
        eventThemeId: dto.eventThemeId ?? null,
        printTemplate: dto.printTemplate ?? 'polaroid_2',
        printTemplates: dto.printTemplates ?? null,
      });
      await this.eventThemeService.validateEventThemeCreate(entity, manager);

      let saved: Event;
      try {
        saved = await events.save(entity);
      } catch (error) {
        this.logger.error(error, 'Error creating event');
        if (
          isUniqueViolation(error) &&
          error instanceof QueryFailedError &&
          String(error.driverError?.detail ?? '').includes('(contract_id)')
        ) {
          throw new ConflictException(
            EXCEPTION_RESPONSE.EVENT_CONTRACT_ALREADY_HAS_EVENT,
          );
        }
        throw error;
      }
      return plainToInstance(EventResponseDto, saved, {
        excludeExtraneousValues: true,
      });
    });
  }

  async getByToken(token: string): Promise<EventResponseDto> {
    const event = await this.eventRepository.findOne({ where: { token }, relations: { eventTheme: true } });
    if (!event) {
      throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_NOT_FOUND);
    }
    // Public read: the admin-only gallery status override is never exposed.
    return plainToInstance(
      EventResponseDto,
      { ...event, galleryStatus: undefined },
      { excludeExtraneousValues: true },
    );
  }

  async getById(id: number): Promise<EventResponseDto> {
    const event = await this.eventRepository.findOne({
      where: { id },
      relations: { eventTheme: true },
    });
    if (!event) {
      throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_NOT_FOUND);
    }
    return plainToInstance(EventResponseDto, event, {
      excludeExtraneousValues: true,
    });
  }

  /**
   * Public lookup behind brillipoint.com's "find your event": returns only
   * tokens. The key is matched ignoring case and surrounding spaces; an
   * unknown key, a key that matches two events (the unique index is
   * case-sensitive) and a `public` event (#55) all answer the same 404.
   */
  async lookupByKey(key: string, sessionNumber?: number): Promise<EventLookupResponseDto> {
    const matches = await this.eventRepository
      .createQueryBuilder('event')
      .where('LOWER(event.key) = LOWER(:key)', { key: key.trim() })
      .take(2)
      .getMany();
    const event = matches.length === 1 ? matches[0] : null;
    if (!event || event.galleryVisibility !== GALLERY_VISIBILITY.PRIVATE) {
      throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_NOT_FOUND);
    }

    if (sessionNumber == null) {
      return { eventToken: event.token, sessionToken: null, session: 'not_requested' };
    }

    const sessions = await this.eventRepository.manager.getRepository(Session).find({
      where: { eventId: event.id, sessionNumber },
      select: { sessionToken: true },
      take: 2,
    });
    if (sessions.length === 1) {
      return { eventToken: event.token, sessionToken: sessions[0].sessionToken, session: 'found' };
    }
    return {
      eventToken: event.token,
      sessionToken: null,
      session: sessions.length === 0 ? 'not_found' : 'ambiguous',
    };
  }

  async getByKey(key: string): Promise<EventResponseDto> {
    const event = await this.eventRepository.findOne({ where: { key }, relations: { eventTheme: true, serviceType: true } });
    if (!event) {
      throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_NOT_FOUND);
    }

    console.log('eventeeeeee', event)
    return plainToInstance(EventResponseDto, event, {
      excludeExtraneousValues: true,
    });
  }

  async list(): Promise<EventResponseDto[]> {
    const events = await this.eventRepository.find({
      order: { createdAt: 'DESC' },
    });
    return events.map((event) =>
      plainToInstance(EventResponseDto, event, {
        excludeExtraneousValues: true,
      }),
    );
  }

  async update(id: number, dto: UpdateEventDto): Promise<EventResponseDto> {
    const updateWithManager = async (
      manager: EntityManager,
    ): Promise<EventResponseDto> => {
      const events = manager.getRepository(Event);
      const event = await events.findOne({ where: { id } });
      if (!event) {
        throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_NOT_FOUND);
      }
      if (dto.eventThemeId != null) {
        const presetExists = await manager
          .getRepository(EventTheme)
          .exists({ where: { id: dto.eventThemeId } });
        if (!presetExists) {
          throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_THEME_NOT_FOUND);
        }
      }
      const serviceStartsAt = dto.serviceStartsAt ?? event.serviceStartsAt;
      const serviceEndsAt = dto.serviceEndsAt ?? event.serviceEndsAt;
      if (
        serviceStartsAt != null &&
        serviceEndsAt != null &&
        serviceEndsAt.getTime() <= serviceStartsAt.getTime()
      ) {
        throw new BadRequestException(
          'serviceEndsAt must be after serviceStartsAt',
        );
      }

      if (
        dto.eventThemeId !== undefined ||
        dto.themeOverrides !== undefined
      ) {
        await this.eventThemeService.validateEventThemeUpdate(
          {
            ...event,
            ...dto,
            eventThemeId:
              dto.eventThemeId !== undefined
                ? dto.eventThemeId
                : event.eventThemeId,
            themeOverrides:
              dto.themeOverrides !== undefined
                ? dto.themeOverrides
                : event.themeOverrides,
          },
          manager,
        );
      }

      const key = dto.key?.trim() ?? event.key;
      // An unchanged key is accepted even if an older event already collides with it.
      if (key !== event.key) {
        await this.assertKeyAvailable(events, key, id);
      }

      Object.assign(event, dto, { key });
      const saved = await events.save(event);
      return plainToInstance(EventResponseDto, saved, {
        excludeExtraneousValues: true,
      });
    };

    const changesTheme =
      dto.eventThemeId !== undefined || dto.themeOverrides !== undefined;
    // Key changes share the lock `create` holds, so two events cannot claim one key at once.
    return changesTheme || dto.key !== undefined
      ? withThemeWriteLock(this.eventRepository.manager, updateWithManager)
      : updateWithManager(this.eventRepository.manager);
  }

  /**
   * Keys are compared ignoring case and surrounding spaces, as `lookupByKey`
   * does for guests; the unique index alone would let `Boda` and `boda` coexist.
   */
  private async assertKeyAvailable(
    events: Repository<Event>,
    key: string,
    ownId?: number,
  ): Promise<void> {
    const query = events
      .createQueryBuilder('event')
      .where('LOWER(TRIM(event.key)) = LOWER(:key)', { key });
    if (ownId !== undefined) {
      query.andWhere('event.id != :ownId', { ownId });
    }
    if (await query.getExists()) {
      throw new ConflictException(EXCEPTION_RESPONSE.EVENT_KEY_ALREADY_EXISTS);
    }
  }

  async findOneByToken(token: string): Promise<Event> {
    const event = await this.eventRepository.findOne({ where: { token } });
    if (!event) {
      throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_NOT_FOUND);
    }
    return event;
  }

  async findActive(): Promise<Event | null> {
    const now = new Date();
    const cutoff = new Date(now.getTime() - 5 * 60 * 60 * 1000);
    return this.eventRepository
      .createQueryBuilder('event')
      .where('event.serviceStartsAt <= :now', { now })
      .andWhere('event.serviceEndsAt >= :cutoff', { cutoff })
      .getOne();
  }

  /**
   * `active` whenever the event's `galleryStatus` is `demo` (staff override,
   * e.g. for sales demos). Otherwise (`auto`) `finished` when the
   * contract has no EVENT booking, or when the booking's `serviceStartsAt` is
   * more than 30 days in the past; `active` otherwise. See "Phase 1b" in
   * `odd/tasks/event-fields-deprecation.md`: the booking is the only
   * source of schedule/status — there is no event-field fallback.
   */
  getPublicEventStatus(
    booking: { serviceStartsAt: Date } | null,
    event: { galleryStatus: GALLERY_STATUS } | null,
    now: Date = new Date(),
  ): 'finished' | 'active' {
    if (event?.galleryStatus === GALLERY_STATUS.DEMO) {
      return 'active';
    }

    if (booking == null) {
      return 'finished';
    }

    const finishedAt = new Date(
      booking.serviceStartsAt.getTime() + PUBLIC_EVENT_FINISHED_AFTER_DAYS * MS_PER_DAY,
    );

    return now.getTime() > finishedAt.getTime() ? 'finished' : 'active';
  }

  /** Single (non-soft-deleted) EVENT booking for a contract, or null. */
  async findEventBooking(contractId: number): Promise<Booking | null> {
    return this.bookingRepository.findOne({
      where: { contractId, purpose: BOOKING_PURPOSE.EVENT },
    });
  }

  // ─── v2 read model ─────────────────────────────────────────────────────
  // Schedule/venue/mapsUrl come only from the contract's EVENT booking; an
  // event with no EVENT booking has null schedule/location and is always
  // `finished`. See `odd/tasks/event-fields-deprecation.md`, "Phase 1b".

  async getByTokenV2(token: string): Promise<EventV2ResponseDto> {
    const event = await this.eventRepository.findOne({
      where: { token },
      relations: { eventTheme: true },
    });
    if (!event) {
      throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_NOT_FOUND);
    }
    const booking = await this.findEventBooking(event.contractId);
    return this.toEventV2ResponseDto(event, booking);
  }

  async getByIdV2(id: number): Promise<EventV2ResponseDto> {
    const event = await this.eventRepository.findOne({
      where: { id },
      relations: { eventTheme: true },
    });
    if (!event) {
      throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_NOT_FOUND);
    }
    const [booking, activePhotoCount] = await Promise.all([
      this.findEventBooking(event.contractId),
      this.countActivePhotos(event.id),
    ]);
    return this.toEventV2ResponseDto(event, booking, {
      activePhotoCount,
      galleryStatus: event.galleryStatus,
    });
  }

  /** Photos of the event, excluding soft-deleted ones (TypeORM default). */
  private countActivePhotos(eventId: number): Promise<number> {
    return this.eventRepository.manager.count(Photo, { where: { eventId } });
  }

  async getByKeyV2(key: string): Promise<EventV2ResponseDto> {
    const event = await this.eventRepository.findOne({
      where: { key },
      relations: { eventTheme: true },
    });
    if (!event) {
      throw new NotFoundException(EXCEPTION_RESPONSE.EVENT_NOT_FOUND);
    }
    const booking = await this.findEventBooking(event.contractId);
    return this.toEventV2ResponseDto(event, booking);
  }

  async listV2(): Promise<EventV2ResponseDto[]> {
    const events = await this.eventRepository.find({
      order: { createdAt: 'DESC' },
      relations: { eventTheme: true },
    });
    const bookingsByContractId = await this.findEventBookingsForContracts(
      events.map((event) => event.contractId),
    );
    return events.map((event) =>
      this.toEventV2ResponseDto(event, bookingsByContractId.get(event.contractId) ?? null),
    );
  }

  /** Batched lookup to avoid N+1 when resolving a list of events. */
  private async findEventBookingsForContracts(
    contractIds: number[],
  ): Promise<Map<number, Booking>> {
    const uniqueContractIds = [...new Set(contractIds)];
    if (uniqueContractIds.length === 0) {
      return new Map();
    }
    const bookings = await this.bookingRepository.find({
      where: { contractId: In(uniqueContractIds), purpose: BOOKING_PURPOSE.EVENT },
    });
    return new Map(bookings.map((booking) => [booking.contractId as number, booking]));
  }

  private toEventV2ResponseDto(
    event: Event,
    booking: Booking | null,
    adminFields: { activePhotoCount?: number; galleryStatus?: GALLERY_STATUS } = {},
  ): EventV2ResponseDto {
    return plainToInstance(
      EventV2ResponseDto,
      {
        ...event,
        // Admin-only: present only when the caller passes it in adminFields.
        galleryStatus: undefined,
        ...adminFields,
        serviceStartsAt: booking?.serviceStartsAt ?? null,
        serviceEndsAt: booking?.serviceEndsAt ?? null,
        venueName: booking?.venueName ?? null,
        mapsUrl: booking?.mapsUrl ?? null,
        bookingId: booking?.id ?? null,
        status: this.getPublicEventStatus(booking, event),
      },
      { excludeExtraneousValues: true },
    );
  }
}
