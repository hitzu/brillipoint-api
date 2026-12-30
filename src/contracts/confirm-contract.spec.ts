import { randomUUID } from 'node:crypto';

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { EntityManager } from 'typeorm';

import { BrandFactory } from '../../test/factories/brands/brands.factories';
import { UserFactory } from '../../test/factories/user/user.factory';
import { BookingsService } from '../bookings/bookings.service';
import { Booking } from '../bookings/entities/booking.entity';
import { Brand } from '../brands/entities/brand.entity';
import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { CatalogProduct } from '../catalog/entities/catalog-product.entity';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { AppDataSource as ds } from '../config/database/data-source';
import { OperationalRule } from '../operational-rules/entities/operational-rule.entity';
import { OperationalRulesResolver } from '../operational-rules/operational-rules.resolver';
import { Payment } from '../payments/entities/payment.entity';
import { Quote } from '../quoter/entities/quote.entity';
import { QuotesService } from '../quoter/quotes.service';
import { ConfirmContractService } from './confirm-contract.service';
import { ConfirmContractDto } from './dto/confirm-contract.dto';
import { ContractItem } from './entities/contract-item.entity';
import { Contract } from './entities/contract.entity';
import { CONTRACT_ORIGIN } from './types/contract-origin.types';
import { PAYMENT_METHOD } from './types/payment-method.types';

describe('contract confirmation', () => {
  let quotes: QuotesService;
  let confirm: ConfirmContractService;
  let brand: Brand;
  let userId: number;
  let serviceId: number;
  let productId: number;

  beforeEach(async () => {
    const productsRepo = ds.getRepository(CatalogProduct);
    const products = new CatalogProductsService(productsRepo);
    const services = new CatalogServicesService(
      ds.getRepository(CatalogService),
      productsRepo,
    );
    quotes = new QuotesService(
      ds.getRepository(Quote),
      ds.getRepository(Brand),
      products,
      services,
      new OperationalRulesResolver(ds.getRepository(OperationalRule)),
    );
    confirm = new ConfirmContractService(ds, quotes);
    brand = await new BrandFactory(ds).create();
    userId = (await new UserFactory(ds).create()).id;
    productId = (
      await products.create({
        name: 'Llavero',
        description: 'Llavero',
        suggestedPrice: 20,
      })
    ).id;
    serviceId = (
      await services.create({
        name: 'Photobooth',
        description: 'Cabina',
        suggestedPrice: 4150,
        components: [{ text: '2 horas de servicio' }],
      })
    ).id;
  });

  const deposit = { amount: 1000, method: PAYMENT_METHOD.CASH };
  const schedule = {
    eventDate: '2027-03-20',
    startTime: '10:00',
    endTime: '14:00',
  };
  const offer = () => ({
    brandId: brand.id,
    items: [{ serviceId, quantity: 1, unitPrice: 4150 }],
  });
  const direct = (extra: object = {}): ConfirmContractDto => ({
    confirmationKey: randomUUID(),
    userId,
    clientName: 'Ana López',
    clientPhone: '5512345678',
    ...schedule,
    offer: offer(),
    deposit,
    ...extra,
  });
  const createQuote = (extra: object = {}) =>
    quotes.create({
      brandId: brand.id,
      leadSource: 'instagram',
      customerName: 'Ana López',
      customerEmail: 'ana@example.com',
      ...schedule,
      discounts: [{ type: 'amount', value: 150, label: 'Promo boda' }],
      items: [
        { serviceId, quantity: 1, unitPrice: 4000 },
        { productId, quantity: 10, unitPrice: 30, giftUnits: 2 },
      ],
      ...extra,
    });
  const fromQuote = (quoteId: number, extra: object = {}) => ({
    confirmationKey: randomUUID(),
    userId,
    quoteId,
    deposit,
    ...extra,
  });
  const counts = async () => [
    await ds.getRepository(Contract).count({ withDeleted: true }),
    await ds.getRepository(Payment).count({ withDeleted: true }),
    await ds.getRepository(Booking).count({ withDeleted: true }),
  ];
  const codeOf = (promise: Promise<unknown>) =>
    promise.then(
      () => 'resolved',
      (error: { response?: { code?: number } }) => error.response?.code,
    );

  it.each([['abc'], ['x'], ['12345']])(
    'does not accept %s as the only contact',
    async (clientPhone) => {
      await expect(
        confirm.confirm(direct({ clientPhone })),
      ).rejects.toMatchObject({ response: { code: 69, missing: ['contact'] } });
      const quote = await createQuote({
        customerEmail: undefined,
        customerPhone: clientPhone,
      });
      await expect(confirm.confirm(fromQuote(quote.id))).rejects.toMatchObject({
        response: { code: 69, missing: ['contact'] },
      });
      expect(await counts()).toEqual([0, 0, 0]);
    },
  );

  it('accepts a phone written with separators and country code', async () => {
    const result = await confirm.confirm(
      direct({ clientPhone: '+52 (55) 1234-5678' }),
    );
    expect(result.clientPhone).toBe('+52 (55) 1234-5678');
  });

  it('rejects an unusable phone sent along with an email', async () => {
    await expect(
      confirm.confirm(
        direct({ clientPhone: 'x', clientEmail: 'ana@example.com' }),
      ),
    ).rejects.toMatchObject({ response: { code: 69, missing: ['contact'] } });
    expect(await counts()).toEqual([0, 0, 0]);
  });

  it('skips the unusable phone of a quote that has an email', async () => {
    const quote = await createQuote({
      customerEmail: 'ana@example.com',
      customerPhone: 'x',
    });
    const result = await confirm.confirm(fromQuote(quote.id));
    expect(
      await ds.getRepository(Contract).findOneByOrFail({ id: result.id }),
    ).toMatchObject({ clientPhone: null, clientEmail: 'ana@example.com' });
  });

  it.each([
    ['date', { eventDate: '2027-05-05' }],
    ['start', { startTime: '18:00' }],
    ['end', { endTime: '20:00' }],
  ])('rejects a %s that contradicts the quote', async (_field, extra) => {
    const quote = await createQuote();
    await expect(
      confirm.confirm(fromQuote(quote.id, extra)),
    ).rejects.toMatchObject({ status: 400, response: { code: 73 } });
    expect(await counts()).toEqual([0, 0, 0]);
  });

  it('accepts a schedule that repeats the quote', async () => {
    const quote = await createQuote();
    await confirm.confirm(fromQuote(quote.id, schedule));
    expect(await counts()).toEqual([1, 1, 1]);
  });

  it('sells directly: one contract, one payment, one booking', async () => {
    const result = await confirm.confirm(direct());

    expect(result).toMatchObject({ total: 4150, subtotal: 4150 });
    const contract = await ds.getRepository(Contract).findOneByOrFail({
      id: result.id,
    });
    expect(contract).toMatchObject({
      origin: CONTRACT_ORIGIN.QUOTER,
      quoteId: null,
      brandId: brand.id,
      userId,
      sku: 'photobooth20Mar27AnaLopez',
    });
    expect(await ds.getRepository(Payment).find()).toMatchObject([
      { contractId: result.id, amount: 1000, method: 'cash' },
    ]);
    expect(await ds.getRepository(Booking).find()).toMatchObject([
      {
        contractId: result.id,
        purpose: 'event',
        status: 'confirmed',
        eventDate: '2027-03-20',
        serviceStartsAt: new Date('2027-03-20T16:00:00.000Z'),
        serviceEndsAt: new Date('2027-03-20T20:00:00.000Z'),
        title: 'Ana López',
      },
    ]);
    expect(
      await ds
        .getRepository(ContractItem)
        .find({ relations: { components: true } }),
    ).toMatchObject([
      {
        serviceId,
        name: 'Photobooth',
        total: 4150,
        components: [{ text: '2 horas de servicio' }],
      },
    ]);
    expect(await ds.getRepository(Quote).count()).toBe(0);
  });

  it('books a block that ends on the next day', async () => {
    await confirm.confirm(direct({ startTime: '20:00', endTime: '02:00' }));

    expect(await ds.getRepository(Booking).find()).toMatchObject([
      {
        eventDate: '2027-03-20',
        serviceEndsAt: new Date('2027-03-21T08:00:00.000Z'),
      },
    ]);
  });

  it('converts a quote with its own prices, gifts, discounts and link', async () => {
    const quote = await createQuote();
    await ds
      .getRepository(CatalogService)
      .update(serviceId, { suggestedPrice: 9999, name: 'Renamed' });

    const result = await confirm.confirm(fromQuote(quote.id));

    const saved = await ds.getRepository(Quote).findOneByOrFail({
      id: quote.id,
    });
    const contract = await ds.getRepository(Contract).findOneOrFail({
      where: { id: result.id },
      relations: { soldItems: { components: true } },
    });
    expect(contract).toMatchObject({
      quoteId: quote.id,
      token: saved.token,
      clientName: 'Ana López',
      clientEmail: 'ana@example.com',
      subtotal: saved.initial,
      discountTotal: saved.savings,
      total: saved.total,
      discounts: saved.discounts,
      discountAmounts: saved.discountAmounts,
    });
    expect(
      contract.soldItems!.sort((a, b) => a.position - b.position),
    ).toMatchObject([
      { name: 'Photobooth', unitPrice: 4000 },
      { name: 'Llavero', quantity: 10, unitPrice: 30, giftUnits: 2 },
    ]);
    // Booked at the quoted hours.
    expect(await ds.getRepository(Booking).find()).toMatchObject([
      { serviceStartsAt: new Date('2027-03-20T16:00:00.000Z') },
    ]);
    expect((await quotes.findOne(quote.id)).contractId).toBe(result.id);
    expect((await quotes.findAll())[0].contractId).toBe(result.id);
  });

  it('asks only for what the quote is missing', async () => {
    const quote = await createQuote({ startTime: null, endTime: null });

    await expect(confirm.confirm(fromQuote(quote.id))).rejects.toMatchObject({
      response: { code: 69, missing: ['startTime', 'endTime'] },
    });
    await confirm.confirm(
      fromQuote(quote.id, { startTime: '10:00', endTime: '14:00' }),
    );

    expect(await counts()).toEqual([1, 1, 1]);
  });

  it.each([
    ['name', { clientName: '  ' }, ['clientName']],
    ['any contact', { clientPhone: null }, ['contact']],
    ['date', { eventDate: undefined }, ['eventDate']],
    ['offer', { offer: undefined }, ['offer']],
  ])('refuses a direct sale without %s', async (_label, extra, missing) => {
    await expect(confirm.confirm(direct(extra))).rejects.toMatchObject({
      response: { code: 69, missing },
    });
    expect(await counts()).toEqual([0, 0, 0]);
  });

  it('accepts email as the only contact', async () => {
    await confirm.confirm(
      direct({ clientPhone: undefined, clientEmail: 'ana@example.com' }),
    );

    expect(await counts()).toEqual([1, 1, 1]);
  });

  it.each([
    undefined,
    { amount: 0, method: 'cash' },
    { amount: -1, method: 'cash' },
    { amount: 100 },
  ])('rejects the deposit %j', async (bad) => {
    const errors = await validate(
      plainToInstance(ConfirmContractDto, direct({ deposit: bad })),
    );

    expect(errors.map((error) => error.property)).toEqual(['deposit']);
  });

  it('accepts a complete request', async () => {
    expect(
      await validate(plainToInstance(ConfirmContractDto, direct())),
    ).toEqual([]);
  });

  it.each([
    ['payment', Payment],
    ['booking', Booking],
  ])('leaves nothing behind when the %s fails', async (_label, entity) => {
    const quote = await createQuote();
    const save = EntityManager.prototype.save;
    const spy = jest
      .spyOn(EntityManager.prototype, 'save')
      .mockImplementation(function (this: EntityManager, ...args: unknown[]) {
        if (args[0] instanceof entity) throw new Error('boom');
        return (save as (...a: unknown[]) => Promise<unknown>).apply(
          this,
          args,
        );
      });

    await expect(confirm.confirm(fromQuote(quote.id))).rejects.toThrow('boom');
    spy.mockRestore();

    expect(await counts()).toEqual([0, 0, 0]);
    expect(await ds.getRepository(ContractItem).count()).toBe(0);
    expect((await quotes.findOne(quote.id)).contractId).toBeNull();
  });

  it('returns the same sale when the key repeats, even at once', async () => {
    const quote = await createQuote();
    const request = fromQuote(quote.id);

    const [first, second] = await Promise.all([
      confirm.confirm(request),
      confirm.confirm(request),
    ]);
    const third = await confirm.confirm(request);

    expect(second.id).toBe(first.id);
    expect(third.id).toBe(first.id);
    expect(await counts()).toEqual([1, 1, 1]);
  });

  it('gives a disputed schedule to the first sale and keeps the other quote', async () => {
    const [a, b] = [await createQuote(), await createQuote()];

    const results = await Promise.allSettled([
      confirm.confirm(fromQuote(a.id)),
      confirm.confirm(fromQuote(b.id)),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(await counts()).toEqual([1, 1, 1]);
    expect(await ds.getRepository(Quote).count()).toBe(2);
  });

  it('shares the agenda with bookings of the previous system', async () => {
    const bookings = new BookingsService(
      ds.getRepository(Booking),
      ds.getRepository(Contract),
    );
    const legacy = () =>
      bookings.create({
        scheduleType: 'exact',
        eventDate: '2027-03-20',
        serviceStartsAt: new Date('2027-03-20T17:00:00.000Z'),
        serviceEndsAt: new Date('2027-03-20T18:00:00.000Z'),
      } as never);

    const results = await Promise.allSettled([
      confirm.confirm(direct()),
      legacy(),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await ds.getRepository(Booking).count()).toBe(1);
  });

  it('does not convert a quote twice', async () => {
    const quote = await createQuote();
    const { id } = await confirm.confirm(fromQuote(quote.id));
    await ds.getRepository(Booking).softDelete({ contractId: id });
    await ds.getRepository(Contract).softDelete(id);

    expect(await codeOf(confirm.confirm(fromQuote(quote.id)))).toBe(66);
    expect((await quotes.findOne(quote.id)).contractId).toBe(id);
  });

  const sourceOf = async ({ id }: { id: number }) =>
    (await ds.getRepository(Contract).findOneByOrFail({ id })).leadSource;

  it('keeps the source of the quote it came from', async () => {
    // Arrange
    const quote = await createQuote();

    // Act
    const sale = await confirm.confirm(fromQuote(quote.id));

    // Assert
    expect(await sourceOf(sale)).toBe('instagram');
  });

  it('keeps the source empty when an older quote never had one', async () => {
    // Arrange
    const quote = await createQuote();
    await ds.getRepository(Quote).update(quote.id, { leadSource: null });

    // Act
    const sale = await confirm.confirm(fromQuote(quote.id));

    // Assert
    expect(await sourceOf(sale)).toBeNull();
  });

  it('records a direct sale as coming from the expo', async () => {
    // Act
    const sale = await confirm.confirm(direct());

    // Assert
    expect(await sourceOf(sale)).toBe('expo');
  });

  const transportOf = async ({ id }: { id: number }) => {
    const { transportStatus, transportAmount, transportQuotedAt } = await ds
      .getRepository(Contract)
      .findOneByOrFail({ id });
    return { transportStatus, transportAmount, transportQuotedAt };
  };

  it.each([
    [{}, 'pending_quote', null],
    [{ transportStatus: 'included' }, 'included', null],
    [{ transportStatus: 'quoted', transportAmount: 450.5 }, 'quoted', 450.5],
  ])(
    'sells a quote with transport %j as offered',
    async (transport, transportStatus, transportAmount) => {
      // Arrange
      const quote = await createQuote(transport);

      // Act
      const sale = await confirm.confirm(fromQuote(quote.id));

      // Assert
      expect(await transportOf(sale)).toEqual({
        transportStatus,
        transportAmount,
        transportQuotedAt: transportAmount ? (expect.any(Date) as Date) : null,
      });
    },
  );

  it('leaves the transport of a direct sale pending', async () => {
    // Act
    const sale = await confirm.confirm(direct());

    // Assert
    expect(await transportOf(sale)).toEqual({
      transportStatus: 'pending_quote',
      transportAmount: null,
      transportQuotedAt: null,
    });
  });

  it('freezes a converted quote', async () => {
    const quote = await createQuote();
    await confirm.confirm(fromQuote(quote.id));

    for (const change of [
      () =>
        quotes.update(quote.id, {
          brandId: brand.id,
          ...offer(),
          customerName: 'X',
        }),
      () => quotes.cancel(quote.id, { reason: 'price' }, userId),
      () => quotes.addFollowUp(quote.id, { reason: 'price' }, userId),
      () => quotes.renew(quote.id, {}),
      () => quotes.reactivate(quote.id, {}),
    ]) {
      expect(await codeOf(change())).toBe(66);
    }
  });

  it('asks to extend an expired quote first', async () => {
    const quote = await createQuote();
    await ds
      .getRepository(Quote)
      .update(quote.id, { validUntil: '2020-01-01' });

    expect(await codeOf(confirm.confirm(fromQuote(quote.id)))).toBe(67);
    await quotes.renew(quote.id, {});
    await confirm.confirm(fromQuote(quote.id));
    expect(await counts()).toEqual([1, 1, 1]);
  });

  it('refuses a direct sale of an unknown brand', async () => {
    const request = direct({ offer: { ...offer(), brandId: 999999 } });

    await expect(confirm.confirm(request)).rejects.toMatchObject({
      status: 400,
    });
    expect(await counts()).toEqual([0, 0, 0]);
  });

  it('does not convert a cancelled quote', async () => {
    const quote = await createQuote();
    await quotes.cancel(quote.id, { reason: 'price' }, userId);

    expect(await codeOf(confirm.confirm(fromQuote(quote.id)))).toBe(68);
    expect(await counts()).toEqual([0, 0, 0]);
  });
});
