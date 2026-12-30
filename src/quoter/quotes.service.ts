import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, EntityManager, ILike, In, Repository } from 'typeorm';

import { Brand } from '../brands/entities/brand.entity';
import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { Contract } from '../contracts/entities/contract.entity';
import { transportColumns } from '../contracts/transport';
import { OperationalRulesResolver } from '../operational-rules/operational-rules.resolver';
import { calculateQuote } from './calculate-quote';
import { CatalogSnapshot, readCatalog } from './catalog-snapshot';
import {
  CreateQuoteDto,
  QuoteFollowUpDto,
  QuoteItemDto,
  QuoteValidityDto,
  UpdateQuoteDto,
} from './dto/quote.dto';
import { QuoteFollowUp } from './entities/quote-follow-up.entity';
import { QuoteItemComponent } from './entities/quote-item-component.entity';
import { QuoteItem } from './entities/quote-item.entity';
import { Quote } from './entities/quote.entity';
import { DEFAULT_VALIDITY_DAYS, validUntilFrom } from './quote-validity';
import {
  toCancelledQuoteDto,
  toPublicQuoteDto,
  toPublicRules,
  toQuoteDto,
  toQuoteSummary,
} from './quote.presenter';

type ComponentCopy = Pick<
  QuoteItemComponent,
  'productId' | 'name' | 'quantity' | 'text'
>;

type Sold = {
  serviceId: number | null;
  productId: number | null;
  components?: { productId: number | null }[];
};

const invalidItem = () =>
  new BadRequestException(EXCEPTION_RESPONSE.QUOTE_ITEM_INVALID);

/** Leaving the status out keeps the stored transport. */
const quoteTransport = ({
  transportStatus,
  transportAmount,
}: Pick<UpdateQuoteDto, 'transportStatus' | 'transportAmount'>) => {
  const transport = transportColumns(
    transportStatus ?? undefined,
    transportAmount ?? undefined,
  );
  return transportStatus ? transport : {};
};

@Injectable()
export class QuotesService {
  constructor(
    @InjectRepository(Quote)
    private readonly quotesRepository: Repository<Quote>,
    @InjectRepository(Brand)
    private readonly brandsRepository: Repository<Brand>,
    private readonly products: CatalogProductsService,
    private readonly services: CatalogServicesService,
    private readonly rules: OperationalRulesResolver,
  ) {}

  async create({ days = DEFAULT_VALIDITY_DAYS, ...dto }: CreateQuoteDto) {
    const values = await this.validateHeader(dto);
    const { id } = await this.quotesRepository.manager.transaction(
      async (manager) => {
        const { items, ...offer } = await this.price(dto, []);
        const quote = await manager.save(
          manager.create(Quote, {
            ...values,
            ...offer,
            token: randomUUID(),
            validUntil: validUntilFrom(new Date(), days),
          }),
        );
        await this.insertItems(manager, quote.id, items);
        return quote;
      },
    );
    return this.findOne(id);
  }

  async findAll(search?: string) {
    const term = search?.trim().replace(/[\\%_]/g, '\\$&');
    const quotes = await this.quotesRepository.find({
      where: term ? { customerName: ILike(`%${term}%`) } : {},
      order: { createdAt: 'DESC', id: 'DESC' },
    });
    await this.attachBrands(quotes);
    await this.attachContracts(quotes);
    await this.attachFollowUps(quotes);
    return quotes.map(toQuoteSummary);
  }

  async findOne(id: number) {
    const quote = await this.load({ id });
    await this.attachFollowUps([quote]);
    return toQuoteDto(quote);
  }

  /** Prices an offer against the current catalog without storing a quote. */
  async priceOffer(
    offer: Pick<UpdateQuoteDto, 'items' | 'discounts'> & { brandId: number },
  ) {
    await this.assertBrandExists(offer.brandId);
    return this.price(offer, []);
  }

  private async assertBrandExists(id: number) {
    if (!(await this.brandsRepository.existsBy({ id }))) {
      throw new BadRequestException(EXCEPTION_RESPONSE.BRAND_NOT_FOUND);
    }
  }

  /** Locks the quote row; a converted quote can no longer change. */
  async lockUnconverted(manager: EntityManager, id: number) {
    const locked = await manager.findOne(Quote, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!locked) {
      throw new NotFoundException(EXCEPTION_RESPONSE.QUOTE_NOT_FOUND);
    }
    // A cancelled contract still counts: the sale happened.
    const converted = await manager.exists(Contract, {
      where: { quoteId: id },
      withDeleted: true,
    });
    if (converted) {
      throw new ConflictException(EXCEPTION_RESPONSE.QUOTE_CONVERTED);
    }
  }

  async findPublic(token: string) {
    const quote = await this.load({ token });
    if (quote.status === 'cancelled') return toCancelledQuoteDto(quote);

    const rules = await this.rulesFor(quote.brandId, quote.items ?? []);
    return toPublicQuoteDto(quote, rules);
  }

  /** The issuer of a sale and the rules in force for what was sold. */
  async describeSale(brandId: number, items: Sold[]) {
    const [brand, rules] = await Promise.all([
      this.brandsRepository.findOne({
        where: { id: brandId },
        withDeleted: true,
      }),
      this.rulesFor(brandId, items),
    ]);
    return {
      brand: { name: brand!.name, logoUrl: brand!.logoUrl },
      rules: toPublicRules(rules),
    };
  }

  // Current rules, resolved from what was offered and not from the catalog.
  private rulesFor(brandId: number, items: Sold[]) {
    return this.rules.resolve({
      brandId,
      serviceIds: items.flatMap((item) => item.serviceId ?? []),
      productIds: items.flatMap((item) => [
        ...(item.productId === null ? [] : [item.productId]),
        ...(item.components ?? []).flatMap((row) => row.productId ?? []),
      ]),
    });
  }

  renew(id: number, { days = DEFAULT_VALIDITY_DAYS }: QuoteValidityDto) {
    return this.change(id, { validUntil: validUntilFrom(new Date(), days) });
  }

  reactivate(id: number, { days = DEFAULT_VALIDITY_DAYS }: QuoteValidityDto) {
    return this.change(id, {
      status: 'active',
      validUntil: validUntilFrom(new Date(), days),
    });
  }

  /** Cancelling always leaves its reason among the follow-ups. */
  cancel(id: number, dto: QuoteFollowUpDto, authorId: number) {
    return this.change(id, { status: 'cancelled' }, { dto, authorId });
  }

  async addFollowUp(id: number, dto: QuoteFollowUpDto, authorId: number) {
    await this.quotesRepository.manager.transaction(async (manager) => {
      await this.lockUnconverted(manager, id);
      await this.insertFollowUp(manager, id, dto, authorId);
    });
    return this.findOne(id);
  }

  private async insertFollowUp(
    manager: EntityManager,
    quoteId: number,
    { reason, comment = null }: QuoteFollowUpDto,
    authorId: number,
  ) {
    await manager.insert(QuoteFollowUp, { quoteId, reason, comment, authorId });
  }

  async update(id: number, dto: UpdateQuoteDto) {
    const values = await this.validateHeader(dto);

    await this.quotesRepository.manager.transaction(async (manager) => {
      // Serializes concurrent edits: the last save wins as a whole.
      await this.lockUnconverted(manager, id);
      const saved = await manager.find(QuoteItem, {
        where: { quoteId: id },
        relations: { components: true },
      });
      const { items, ...offer } = await this.price(dto, saved);

      await manager.update(Quote, id, { ...values, ...offer });
      // Kept concepts are updated in place; only their contents are rewritten.
      const savedIds = saved.map((row) => row.id);
      const keptIds = new Set(items.map((item) => item.id));
      const removedIds = savedIds.filter((itemId) => !keptIds.has(itemId));
      if (savedIds.length > 0) {
        await manager.delete(QuoteItemComponent, { itemId: In(savedIds) });
      }
      if (removedIds.length > 0) {
        await manager.delete(QuoteItem, { id: In(removedIds) });
      }
      await this.insertItems(manager, id, items);
    });
    return this.findOne(id);
  }

  private async load(where: { id: number } | { token: string }) {
    const quote = await this.quotesRepository.findOne({
      where,
      relations: { items: { components: true } },
    });
    if (!quote) {
      throw new NotFoundException(EXCEPTION_RESPONSE.QUOTE_NOT_FOUND);
    }
    await this.attachBrands([quote]);
    await this.attachContracts([quote]);
    return quote;
  }

  // A quote outlives its brand: a removed one still signs what it offered.
  private async attachBrands(quotes: Quote[]) {
    const brands = await this.brandsRepository.find({
      where: { id: In(quotes.map((quote) => quote.brandId)) },
      withDeleted: true,
    });
    const byId = new Map(brands.map((brand) => [brand.id, brand]));
    for (const quote of quotes) quote.brand = byId.get(quote.brandId);
  }

  private async attachContracts(quotes: Quote[]) {
    const contracts = await this.quotesRepository.manager.find(Contract, {
      select: { id: true, quoteId: true },
      where: { quoteId: In(quotes.map((quote) => quote.id)) },
      withDeleted: true,
    });
    const byQuote = new Map(contracts.map((row) => [row.quoteId, row.id]));
    for (const quote of quotes)
      quote.contractId = byQuote.get(quote.id) ?? null;
  }

  private async attachFollowUps(quotes: Quote[]) {
    const rows = await this.quotesRepository.manager.find(QuoteFollowUp, {
      where: { quoteId: In(quotes.map((quote) => quote.id)) },
      relations: { author: true },
      order: { id: 'DESC' },
      // A removed account still signs what it wrote.
      withDeleted: true,
    });
    const byQuote = new Map<number, QuoteFollowUp[]>();
    for (const row of rows) {
      byQuote.set(row.quoteId, [...(byQuote.get(row.quoteId) ?? []), row]);
    }
    for (const quote of quotes) quote.followUps = byQuote.get(quote.id) ?? [];
  }

  private async change(
    id: number,
    values: Partial<Pick<Quote, 'status' | 'validUntil'>>,
    followUp?: { dto: QuoteFollowUpDto; authorId: number },
  ) {
    await this.quotesRepository.manager.transaction(async (manager) => {
      await this.lockUnconverted(manager, id);
      await manager.update(Quote, id, values);
      if (followUp) {
        const { dto, authorId } = followUp;
        await this.insertFollowUp(manager, id, dto, authorId);
      }
    });
    return this.findOne(id);
  }

  private async validateHeader(dto: Omit<UpdateQuoteDto, 'items'>) {
    const eventDate = dto.eventDate ?? null;
    const startTime = dto.startTime ?? null;
    const endTime = dto.endTime ?? null;
    // A schedule is a whole range on a known date. It may cross midnight.
    if (
      (startTime === null) !== (endTime === null) ||
      (startTime !== null && eventDate === null)
    ) {
      throw new BadRequestException(EXCEPTION_RESPONSE.QUOTE_SCHEDULE_INVALID);
    }
    const transport = quoteTransport(dto);
    await this.assertBrandExists(dto.brandId);
    return {
      ...transport,
      brandId: dto.brandId,
      // Undefined leaves the stored source alone.
      leadSource: dto.leadSource ?? undefined,
      customerName: dto.customerName,
      customerPhone: dto.customerPhone ?? null,
      customerEmail: dto.customerEmail ?? null,
      eventDate,
      startTime,
      endTime,
    };
  }

  private async price(
    dto: Pick<UpdateQuoteDto, 'items' | 'discounts'>,
    saved: QuoteItem[],
  ) {
    const catalog = await readCatalog(this.products, this.services);
    const offered = new Map(saved.map((item) => [item.id, item]));
    const rows: Awaited<ReturnType<QuotesService['copyItem']>>[] = [];
    for (const input of dto.items) {
      const previous =
        input.id === undefined ? undefined : offered.get(input.id);
      if (input.id !== undefined) {
        if (!previous) throw invalidItem();
        // Each offered concept can be kept only once.
        offered.delete(input.id);
      }
      rows.push(await this.copyItem(input, previous, catalog));
    }

    const discounts = dto.discounts ?? [];
    const result = calculateQuote({ lines: rows, discounts });
    return {
      discounts,
      discountAmounts: result.discounts,
      initial: result.initial,
      savings: result.savings,
      total: result.total,
      items: rows.map((row, position) => {
        const line = result.lines[position];
        return {
          ...row,
          position,
          initial: line.initial as number,
          gift: line.gift,
          discountAmounts: line.discounts,
          total: line.total as number,
        };
      }),
    };
  }

  private async copyItem(
    input: QuoteItemDto,
    previous: QuoteItem | undefined,
    catalog: CatalogSnapshot,
  ) {
    const productId = input.productId ?? null;
    const serviceId = input.serviceId ?? null;
    if (
      (productId === null) === (serviceId === null) ||
      (productId !== null && input.components?.length) ||
      (previous &&
        (previous.productId !== productId || previous.serviceId !== serviceId))
    ) {
      throw invalidItem();
    }

    let name = previous?.name;
    if (!previous) {
      const element =
        productId === null
          ? catalog.services.get(serviceId as number)
          : catalog.products.get(productId);
      const unavailable =
        !element ||
        ('unavailableReasons' in element
          ? element.unavailableReasons.length > 0
          : !element.active);
      if (unavailable) throw invalidItem();
      name = element.name;
    }

    return {
      ...(previous && { id: previous.id }),
      productId,
      serviceId,
      name: name as string,
      quantity: input.quantity,
      unitPrice: input.unitPrice,
      giftUnits: input.giftUnits ?? 0,
      promotional: input.promotional ?? false,
      discounts: input.discounts ?? [],
      components: await this.copyComponents(input, previous, catalog),
    };
  }

  private async copyComponents(
    input: QuoteItemDto,
    previous: QuoteItem | undefined,
    catalog: CatalogSnapshot,
  ): Promise<ComponentCopy[]> {
    const offered = [...(previous?.components ?? [])].sort(
      (a, b) => a.id - b.id,
    );
    const copy = ({ productId, name, quantity, text }: ComponentCopy) => ({
      productId,
      name,
      quantity,
      text,
    });
    if (!input.components && previous) return offered.map(copy);

    const names = new Map(offered.map((row) => [row.productId, row.name]));
    const requested =
      input.components ??
      (input.serviceId
        ? (catalog.services.get(input.serviceId)?.components ?? [])
        : []);
    const rows = await this.services.validateComponents(
      requested.map(({ productId, quantity, text }) => ({
        productId: productId ?? undefined,
        quantity: quantity ?? undefined,
        text: text ?? undefined,
      })),
    );

    return rows.map(({ productId, quantity, text }) => {
      if (productId === null) return { productId, name: null, quantity, text };
      const kept = names.get(productId);
      const product = catalog.products.get(productId);
      if (!kept && !product?.active) throw invalidItem();
      return {
        productId,
        name: kept ?? product!.name,
        quantity,
        text,
      };
    });
  }

  private async insertItems(
    manager: EntityManager,
    quoteId: number,
    items: DeepPartial<QuoteItem>[],
  ) {
    // One by one so component rows keep the order the seller chose.
    for (const item of items) {
      await manager.save(manager.create(QuoteItem, { ...item, quoteId }));
    }
  }
}
