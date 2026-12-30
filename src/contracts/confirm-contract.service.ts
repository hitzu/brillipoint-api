import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { DataSource, EntityManager } from 'typeorm';

import { assertAgendaFree, lockAgenda } from '../bookings/agenda';
import { BOOKING_PURPOSE } from '../bookings/constants/booking_purpose.enum';
import { BOOKING_STATUS } from '../bookings/constants/booking_status.enum';
import { Booking } from '../bookings/entities/booking.entity';
import { BOOKING_SCHEDULE_UTC_OFFSET } from '../bookings/schedule/day-segments';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { Payment } from '../payments/entities/payment.entity';
import { Quote } from '../quoter/entities/quote.entity';
import { businessDate } from '../quoter/quote-validity';
import { QuotesService } from '../quoter/quotes.service';
import { contractSku } from './contract-sku';
import { ConfirmContractDto } from './dto/confirm-contract.dto';
import { ContractDto } from './dto/contract.dto';
import { ContractItem } from './entities/contract-item.entity';
import { Contract } from './entities/contract.entity';
import { CONTRACT_ORIGIN } from './types/contract-origin.types';
import { CONTRACT_STATUS } from './types/contract-status.types';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const instant = (date: string, time: string) =>
  new Date(`${date}T${time}:00${BOOKING_SCHEDULE_UTC_OFFSET}`);

/** Ten digits, optionally behind Mexico's country code. */
const isPhone = (value?: string | null) =>
  /^(521?)?\d{10}$/.test(value?.replace(/\D/g, '') ?? '');

/** Saved rows keep their order by id; freshly priced ones are already in it. */
const idOf = (row: object) => ('id' in row ? Number(row.id) : 0);

/**
 * Turns an offer into a sale: contract, first payment and booking exist
 * together or not at all.
 */
@Injectable()
export class ConfirmContractService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly quotes: QuotesService,
  ) {}

  async confirm(dto: ConfirmContractDto): Promise<ContractDto> {
    const id = await this.dataSource.transaction(async (manager) => {
      // Taken first, so a concurrent retry waits and then finds its own sale.
      await lockAgenda(manager);
      const repeated = await manager.findOne(Contract, {
        where: { confirmationKey: dto.confirmationKey },
        withDeleted: true,
      });
      return repeated?.id ?? this.sell(manager, dto);
    });
    return this.present(id);
  }

  private async sell(manager: EntityManager, dto: ConfirmContractDto) {
    const quote = dto.quoteId
      ? await this.sellableQuote(manager, dto.quoteId)
      : null;
    const sale = this.completeSale(dto, quote);
    const offer = quote ?? (await this.quotes.priceOffer(dto.offer!));
    const brandId = quote?.brandId ?? dto.offer!.brandId;
    const items = [...(offer.items ?? [])].sort(
      (a, b) => a.position - b.position,
    );

    const serviceStartsAt = instant(sale.eventDate, sale.startTime);
    let serviceEndsAt = instant(sale.eventDate, sale.endTime);
    if (serviceEndsAt <= serviceStartsAt) {
      serviceEndsAt = new Date(serviceEndsAt.getTime() + DAY_IN_MS);
    }
    await assertAgendaFree(manager, serviceStartsAt, serviceEndsAt);

    const contract = await manager.save(
      manager.create(Contract, {
        userId: dto.userId,
        brandId,
        clientName: sale.clientName,
        clientPhone: sale.clientPhone,
        clientEmail: sale.clientEmail,
        subtotal: offer.initial,
        discountTotal: offer.savings,
        total: offer.total,
        discounts: offer.discounts,
        discountAmounts: offer.discountAmounts,
        sku: contractSku(items[0].name, sale.eventDate, sale.clientName),
        // The client keeps the link they already have.
        token: quote?.token ?? randomUUID(),
        status: CONTRACT_STATUS.CONFIRMED,
        origin: CONTRACT_ORIGIN.QUOTER,
        quoteId: quote?.id ?? null,
        // Only the expo sells without a quote.
        leadSource: quote ? quote.leadSource : 'expo',
        transportStatus: quote?.transportStatus,
        transportAmount: quote?.transportAmount,
        transportQuotedAt: quote?.transportAmount ? new Date() : null,
        confirmationKey: dto.confirmationKey,
      }),
    );

    // One by one so concepts and contents keep the order the seller chose.
    for (const item of items) {
      await manager.save(
        manager.create(ContractItem, {
          contractId: contract.id,
          position: item.position,
          productId: item.productId,
          serviceId: item.serviceId,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          giftUnits: item.giftUnits,
          promotional: item.promotional,
          discounts: item.discounts,
          discountAmounts: item.discountAmounts,
          initial: item.initial,
          gift: item.gift,
          total: item.total,
          components: [...(item.components ?? [])]
            .sort((a, b) => idOf(a) - idOf(b))
            .map(({ productId, name, quantity, text }) => ({
              productId,
              name,
              quantity,
              text,
            })),
        }),
      );
    }

    const { amount, method, reference, note, receivedAt } = dto.deposit;
    await manager.save(
      manager.create(Payment, {
        contractId: contract.id,
        amount,
        method,
        reference: reference ?? null,
        note: note ?? null,
        receivedAt: receivedAt ? new Date(receivedAt) : new Date(),
      }),
    );
    await manager.save(
      manager.create(Booking, {
        contractId: contract.id,
        status: BOOKING_STATUS.CONFIRMED,
        purpose: BOOKING_PURPOSE.EVENT,
        eventDate: sale.eventDate,
        serviceStartsAt,
        serviceEndsAt,
        title: sale.clientName,
      }),
    );
    return contract.id;
  }

  private async sellableQuote(manager: EntityManager, id: number) {
    await this.quotes.lockUnconverted(manager, id);
    const quote = await manager.findOneOrFail(Quote, {
      where: { id },
      relations: { items: { components: true } },
    });
    if (quote.status === 'cancelled') {
      throw new ConflictException(EXCEPTION_RESPONSE.QUOTE_CANCELLED);
    }
    if (businessDate(new Date()) > quote.validUntil) {
      throw new ConflictException(EXCEPTION_RESPONSE.QUOTE_EXPIRED);
    }
    return quote;
  }

  /** The quote speaks first; the request only fills what it lacks. */
  private completeSale(dto: ConfirmContractDto, quote: Quote | null) {
    const clientName = (dto.clientName ?? quote?.customerName)?.trim();
    const clientPhone =
      [dto.clientPhone, quote?.customerPhone].find(isPhone) ?? null;
    const clientEmail = dto.clientEmail ?? quote?.customerEmail ?? null;
    const eventDate = quote?.eventDate ?? dto.eventDate;
    const startTime = (quote?.startTime ?? dto.startTime)?.slice(0, 5);
    const endTime = (quote?.endTime ?? dto.endTime)?.slice(0, 5);

    const contradicts =
      (quote?.eventDate &&
        dto.eventDate &&
        dto.eventDate !== quote.eventDate) ||
      (quote?.startTime &&
        dto.startTime &&
        dto.startTime.slice(0, 5) !== quote.startTime.slice(0, 5)) ||
      (quote?.endTime &&
        dto.endTime &&
        dto.endTime.slice(0, 5) !== quote.endTime.slice(0, 5));
    if (contradicts) {
      throw new BadRequestException(EXCEPTION_RESPONSE.QUOTE_SCHEDULE_MISMATCH);
    }

    const missing = Object.entries({
      clientName,
      // A phone sent in the request is never dropped silently.
      contact:
        !(dto.clientPhone && !isPhone(dto.clientPhone)) &&
        (clientPhone || clientEmail),
      eventDate,
      startTime,
      endTime,
      offer: quote || dto.offer,
    }).flatMap(([field, value]) => (value ? [] : [field]));
    if (missing.length > 0) {
      throw new BadRequestException({
        ...EXCEPTION_RESPONSE.CONTRACT_DATA_MISSING,
        missing,
      });
    }

    return {
      clientName: clientName!,
      clientPhone,
      clientEmail,
      eventDate: eventDate!,
      startTime: startTime!,
      endTime: endTime!,
    };
  }

  private async present(id: number): Promise<ContractDto> {
    const contract = await this.dataSource
      .getRepository(Contract)
      .findOneOrFail({
        where: { id },
        relations: { bookings: true },
        withDeleted: true,
      });
    return plainToInstance(ContractDto, contract, {
      excludeExtraneousValues: true,
    });
  }
}
