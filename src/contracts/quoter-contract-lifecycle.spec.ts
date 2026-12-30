import { randomUUID } from 'node:crypto';

import { BookingFactory } from '../../test/factories/bookings/booking.factory';
import { BrandFactory } from '../../test/factories/brands/brands.factories';
import { ContractFactory } from '../../test/factories/contracts/contract.factory';
import { PaymentFactory } from '../../test/factories/contracts/payment.factory';
import { UserFactory } from '../../test/factories/user/user.factory';
import { BookingsService } from '../bookings/bookings.service';
import { BOOKING_PURPOSE } from '../bookings/constants/booking_purpose.enum';
import { Booking } from '../bookings/entities/booking.entity';
import { Brand } from '../brands/entities/brand.entity';
import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { CatalogProduct } from '../catalog/entities/catalog-product.entity';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { StoragePort } from '../common/storage/storage.port';
import { AppDataSource as ds } from '../config/database/data-source';
import { Event } from '../events/entities/event.entity';
import { Extra } from '../extras/entities/extra.entity';
import { OperationalRule } from '../operational-rules/entities/operational-rule.entity';
import { RuleCategory } from '../operational-rules/entities/rule-category.entity';
import { RuleService } from '../operational-rules/entities/rule-service.entity';
import { OperationalRulesResolver } from '../operational-rules/operational-rules.resolver';
import { OperationalRulesService } from '../operational-rules/operational-rules.service';
import { RuleCategoriesService } from '../operational-rules/rule-categories.service';
import { Package } from '../packages/entities/package.entity';
import { Payment } from '../payments/entities/payment.entity';
import { PaymentsService } from '../payments/payments.service';
import { PromotionsService } from '../promotions/promotions.service';
import { Quote } from '../quoter/entities/quote.entity';
import { QuotesService } from '../quoter/quotes.service';
import { Slot } from '../slots/entities/slot.entity';
import { ConfirmContractService } from './confirm-contract.service';
import { ContractsService } from './contracts.service';
import { ContractExtra } from './entities/contract-extra.entity';
import { ContractPackage } from './entities/contract-package.entity';
import { ContractSlot } from './entities/contract-slot.entity';
import { Contract } from './entities/contract.entity';
import { CONTRACT_ORIGIN } from './types/contract-origin.types';
import { CONTRACT_STATUS } from './types/contract-status.types';
import { CONTRACT_TRANSPORT_STATUS } from './types/contract-transport-status.types';
import { PAYMENT_METHOD } from './types/payment-method.types';

describe('quoter contract lifecycle', () => {
  let contracts: ContractsService;
  let confirm: ConfirmContractService;
  let bookings: BookingsService;
  let brand: Brand;
  let userId: number;
  let serviceId: number;
  let quotes: QuotesService;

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
    const payments = new PaymentsService(ds.getRepository(Payment), {
      privateBucket: 'local-priv',
    } as unknown as StoragePort);
    contracts = new ContractsService(
      ds,
      payments,
      {} as PromotionsService,
      ds.getRepository(Contract),
      ds.getRepository(Slot),
      ds.getRepository(ContractPackage),
      ds.getRepository(Package),
      ds.getRepository(ContractExtra),
      ds.getRepository(Extra),
      ds.getRepository(ContractSlot),
      ds.getRepository(Event),
      ds.getRepository(Booking),
      quotes,
    );
    bookings = new BookingsService(
      ds.getRepository(Booking),
      ds.getRepository(Contract),
    );
    brand = await new BrandFactory(ds).create();
    userId = (await new UserFactory(ds).create()).id;
    serviceId = (
      await services.create({
        name: 'Photobooth',
        description: 'Cabina',
        suggestedPrice: 4150,
        components: [{ text: '2 horas de servicio' }],
      })
    ).id;
  });

  const sell = async () => {
    const { id } = await confirm.confirm({
      confirmationKey: randomUUID(),
      userId,
      clientName: 'Ana López',
      clientPhone: '5512345678',
      eventDate: '2027-03-20',
      startTime: '10:00',
      endTime: '14:00',
      offer: {
        brandId: brand.id,
        items: [{ serviceId, quantity: 1, unitPrice: 4150 }],
      },
      deposit: { amount: 1000, method: PAYMENT_METHOD.CASH },
    });
    return id;
  };
  const activeBookings = (contractId: number) =>
    ds.getRepository(Booking).countBy({ contractId });
  const legacy = () =>
    new ContractFactory(ds).create({ origin: CONTRACT_ORIGIN.LEGACY });

  describe('finalize', () => {
    it('does not overwrite a cancellation that commits while finalization waits', async () => {
      // Arrange
      const contract = await new ContractFactory(ds).create({
        origin: CONTRACT_ORIGIN.QUOTER,
        total: 4150,
      });
      const booking = await new BookingFactory(ds).create({
        contractId: contract.id,
      });
      const payment = await new PaymentFactory(ds).createForContract(contract, {
        amount: 1000,
      });
      const gate = ds.createQueryRunner();
      await gate.connect();
      await gate.startTransaction();
      const [{ pid: gatePid }] = await gate.query(
        'SELECT pg_backend_pid() AS pid',
      );
      await gate.query('SELECT id FROM contracts WHERE id = $1 FOR UPDATE', [
        contract.id,
      ]);
      const waitForBlockedBackend = async (
        blockers: number[],
        excluded: number[] = [],
      ): Promise<number> => {
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
          const [blocked] = await ds.query(
            `SELECT pid FROM pg_stat_activity
             WHERE datname = current_database()
               AND pid <> pg_backend_pid()
               AND pid <> ALL($2::int[])
               AND pg_blocking_pids(pid) && $1::int[]`,
            [blockers, [gatePid, ...excluded]],
          );
          if (blocked) return blocked.pid;
        }
        throw new Error('Expected PostgreSQL lock barrier was not reached');
      };
      let cancellation: Promise<unknown> = Promise.resolve();
      let finalization: Promise<unknown> = Promise.resolve();
      let outcomes: PromiseSettledResult<unknown>[];

      // Act
      try {
        cancellation = contracts.cancel(contract.id);
        void cancellation.catch(() => undefined);
        const cancelPid = await waitForBlockedBackend([gatePid]);
        finalization = contracts.finalize(contract.id, userId);
        void finalization.catch(() => undefined);
        // Before the fix finalization waits on the row; after it, on the
        // agenda lock held by cancel. Both barriers prove the interleaving.
        await waitForBlockedBackend([gatePid, cancelPid], [cancelPid]);
      } finally {
        await gate.rollbackTransaction();
        await gate.release();
        outcomes = await Promise.allSettled([cancellation, finalization]);
      }

      // Assert
      expect(outcomes[0].status).toBe('fulfilled');
      expect(outcomes[1]).toMatchObject({
        status: 'rejected',
        reason: {
          status: 409,
          message: 'Cannot finalize a cancelled contract',
        },
      });
      const detail = await contracts.getDetail(contract.id);
      expect(detail.contract.status).toBe(CONTRACT_STATUS.CANCELLED);
      expect(detail.paidAmount).toBe(0);
      expect(detail.payments).toEqual([
        expect.objectContaining({ id: payment.id, amount: 1000 }),
      ]);
      expect(await activeBookings(contract.id)).toBe(0);
      expect(
        await ds.getRepository(Booking).findOne({
          where: { id: booking.id },
          withDeleted: true,
        }),
      ).toMatchObject({ deletedAt: expect.any(Date) });
      expect(
        await ds.getRepository(Contract).findOneByOrFail({ id: contract.id }),
      ).toMatchObject({ status: CONTRACT_STATUS.CANCELLED, total: 4150 });
    });

    it('finalizes a confirmed sale without changing its payment or reservation', async () => {
      // Arrange
      const contract = await new ContractFactory(ds).create({
        origin: CONTRACT_ORIGIN.QUOTER,
        total: 4150,
      });
      await new BookingFactory(ds).create({ contractId: contract.id });
      await new PaymentFactory(ds).createForContract(contract, {
        amount: 1000,
      });

      // Act
      const detail = await contracts.finalize(contract.id, userId);

      // Assert
      expect(detail.contract.status).toBe(CONTRACT_STATUS.FINALIZED);
      expect(detail.paidAmount).toBe(1000);
      expect(await activeBookings(contract.id)).toBe(1);
      expect(
        await ds.getRepository(Contract).findOneByOrFail({ id: contract.id }),
      ).toMatchObject({ status: CONTRACT_STATUS.FINALIZED, total: 4150 });
    });

    it('rejects an already cancelled sale without changing its state', async () => {
      // Arrange
      const contract = await new ContractFactory(ds).create({
        origin: CONTRACT_ORIGIN.QUOTER,
        status: CONTRACT_STATUS.CANCELLED,
      });

      // Act
      const result = contracts.finalize(contract.id, userId);

      // Assert
      await expect(result).rejects.toMatchObject({
        status: 409,
        message: 'Cannot finalize a cancelled contract',
      });
      expect(
        await ds.getRepository(Contract).findOneByOrFail({ id: contract.id }),
      ).toMatchObject({ status: CONTRACT_STATUS.CANCELLED });
    });
  });

  it('cancelling frees the date and keeps the payments out of the money', async () => {
    const id = await sell();

    const detail = await contracts.cancel(id);

    expect(detail.contract.status).toBe(CONTRACT_STATUS.CANCELLED);
    expect(await activeBookings(id)).toBe(0);
    expect(detail.payments).toHaveLength(1);
    expect(detail.paidAmount).toBe(0);
    expect(detail.bookings).toHaveLength(1);
    await expect(sell()).resolves.toEqual(expect.any(Number));
  });

  it.each([
    [CONTRACT_TRANSPORT_STATUS.INCLUDED, null, 3150],
    [CONTRACT_TRANSPORT_STATUS.QUOTED, 450.5, 3600.5],
  ])(
    'a sold quote with transport %s owes it on top of the total',
    async (transportStatus, transportAmount, balanceDue) => {
      // Arrange
      const quote = await quotes.create({
        brandId: brand.id,
        leadSource: 'instagram',
        customerName: 'Ana López',
        customerPhone: '5512345678',
        eventDate: '2027-03-20',
        startTime: '10:00',
        endTime: '14:00',
        transportStatus,
        transportAmount,
        items: [{ serviceId, quantity: 1, unitPrice: 4150 }],
      });

      // Act
      const { id } = await confirm.confirm({
        confirmationKey: randomUUID(),
        userId,
        quoteId: quote.id,
        deposit: { amount: 1000, method: PAYMENT_METHOD.CASH },
      });

      // Assert
      const detail = await contracts.getDetail(id);
      expect(detail.contract.total).toBe(4150);
      expect(detail.balanceDue).toBe(balanceDue);
    },
  );

  it('keeps the date on the cancelled contract in the list', async () => {
    const id = await sell();
    await contracts.cancel(id);

    const [listed] = await contracts.list();

    expect(listed.bookings).toHaveLength(1);
    expect(listed.origin).toBe(CONTRACT_ORIGIN.QUOTER);
  });

  it('reopening takes the date back and counts the payments again', async () => {
    const id = await sell();
    await contracts.cancel(id);

    const detail = await contracts.reopen(id, userId);

    expect(detail.contract.status).toBe(CONTRACT_STATUS.CONFIRMED);
    expect(await activeBookings(id)).toBe(1);
    expect(detail.paidAmount).toBe(1000);
    expect(detail.balanceDue).toBe(3150);
  });

  it('does not reopen over a slot that was sold meanwhile', async () => {
    const id = await sell();
    await contracts.cancel(id);
    await sell();

    await expect(contracts.reopen(id, userId)).rejects.toMatchObject({
      status: 409,
      response: {
        conflicts: [expect.objectContaining({ title: 'Ana López' })],
      },
    });

    const contract = await ds.getRepository(Contract).findOneByOrFail({ id });
    expect(contract.status).toBe(CONTRACT_STATUS.CANCELLED);
    expect(await activeBookings(id)).toBe(0);
  });

  it('does not book a date for a cancelled contract', async () => {
    const id = await sell();
    await contracts.cancel(id);

    await expect(
      bookings.create({
        scheduleType: 'exact',
        contractId: id,
        purpose: BOOKING_PURPOSE.EVENT,
        eventDate: '2027-04-01',
        serviceStartsAt: new Date('2027-04-01T16:00:00Z'),
        serviceEndsAt: new Date('2027-04-01T18:00:00Z'),
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(await activeBookings(id)).toBe(0);
  });

  it('rejects any change to its concepts and leaves the amounts alone', async () => {
    const id = await sell();

    for (const change of [
      async () => contracts.addItem(id, { packageId: 1, quantity: 1 }),
      () => contracts.updateItemQuantity(id, 1, { quantity: 2 }, userId),
      () => contracts.removeItem(id, 1, userId),
    ]) {
      await expect(change()).rejects.toMatchObject({
        status: 409,
        response: { code: 70 },
      });
    }

    const contract = await ds.getRepository(Contract).findOneByOrFail({ id });
    expect(contract.total).toBe(4150);
  });

  it('cannot be deleted', async () => {
    const id = await sell();

    await expect(contracts.removeContract(id)).rejects.toMatchObject({
      status: 409,
      response: { code: 71 },
    });

    expect(await activeBookings(id)).toBe(1);
    expect(await ds.getRepository(Contract).countBy({ id })).toBe(1);
  });

  it('leaves older contracts as they were: cancel keeps the date and money', async () => {
    const contract = await legacy();
    await ds.getRepository(Booking).save({
      contractId: contract.id,
      eventDate: '2027-05-01',
      serviceStartsAt: new Date('2027-05-01T16:00:00Z'),
      serviceEndsAt: new Date('2027-05-01T18:00:00Z'),
    });
    await ds.getRepository(Payment).save({
      contractId: contract.id,
      amount: 500,
      method: PAYMENT_METHOD.CASH,
      receivedAt: new Date(),
    });

    const detail = await contracts.cancel(contract.id);

    expect(detail.paidAmount).toBe(500);
    expect(await activeBookings(contract.id)).toBe(1);
    await contracts.removeContract(contract.id);
    expect(await ds.getRepository(Contract).countBy({ id: contract.id })).toBe(
      0,
    );
  });

  describe('team view', () => {
    it('shows the same sold items as the public link', async () => {
      const id = await sell();
      const { token } = await ds
        .getRepository(Contract)
        .findOneByOrFail({ id });

      const { sale } = await contracts.getDetail(id);

      expect(sale?.items).toHaveLength(1);
      expect(sale).toEqual((await contracts.getDetailByToken(token)).sale);
    });

    it('adds no sale to older contracts', async () => {
      const { id } = await legacy();

      const detail = await contracts.getDetail(id);

      expect(detail.sale).toBeUndefined();
    });

    it('keeps a cancelled sale in the place of the date it had', async () => {
      const cancelled = await sell();
      await contracts.cancel(cancelled);
      const later = await legacy();
      await new BookingFactory(ds).create({
        contractId: later.id,
        purpose: BOOKING_PURPOSE.EVENT,
        eventDate: '2027-06-01',
      });

      const list = await contracts.list();

      expect(list.map(({ id }) => id)).toEqual([cancelled, later.id]);
    });
  });

  describe('public link', () => {
    const rules = () =>
      new OperationalRulesService(
        ds.getRepository(OperationalRule),
        ds.getRepository(RuleService),
      );
    const serviceRule = async () => {
      const category = await ds
        .getRepository(RuleCategory)
        .save({ name: 'General' });
      return rules().create({
        title: 'Espacio',
        content: 'Dos por dos metros',
        categoryId: category.id,
        modality: 'specific',
        serviceIds: [serviceId],
      });
    };
    const tokenOf = async (id: number) =>
      (await ds.getRepository(Contract).findOneByOrFail({ id })).token;

    it('shows what was sold and who sold it, with no internal ids', async () => {
      const id = await sell();

      const { sale, packages } = await contracts.getDetailByToken(
        await tokenOf(id),
      );

      expect(packages).toEqual([]);
      expect(sale!.brand).toEqual({ name: brand.name, logoUrl: brand.logoUrl });
      expect(sale!.items).toEqual([
        expect.objectContaining({
          name: 'Photobooth',
          quantity: 1,
          unitPrice: 4150,
          total: 4150,
          components: [
            { name: null, quantity: null, text: '2 horas de servicio' },
          ],
        }),
      ]);
      expect(sale!.items[0]).not.toHaveProperty('serviceId');
      expect(sale!.items[0]).not.toHaveProperty('id');
      expect(sale).toMatchObject({ discounts: [], discountAmounts: [] });
    });

    it('follows the rules in force without touching the sale', async () => {
      const rule = await serviceRule();
      const token = await tokenOf(await sell());
      const shown = async () =>
        (await contracts.getDetailByToken(token)).sale!.rules.map(
          ({ title, content }) => [title, content],
        );

      await rules().update(rule.id, { content: 'Tres por tres metros' });
      expect(await shown()).toEqual([['Espacio', 'Tres por tres metros']]);

      await rules().update(rule.id, { active: false });
      expect(await shown()).toEqual([]);

      await rules().update(rule.id, { active: true });
      expect(await shown()).toEqual([['Espacio', 'Tres por tres metros']]);
      expect((await contracts.getDetailByToken(token)).contract.total).toBe(
        4150,
      );
    });

    it('lists the rules in the category order of the quote', async () => {
      await serviceRule();
      const categories = new RuleCategoriesService(
        ds.getRepository(RuleCategory),
      );
      const [{ id: general }] = await categories.findAll();
      const { id: payments } = await categories.create({ name: 'Pagos' });
      await rules().create({
        title: 'Anticipo',
        content: 'Se paga al reservar',
        categoryId: payments,
        modality: 'specific',
        serviceIds: [serviceId],
      });
      await categories.reorder([payments, general]);
      const quote = await quotes.create({
        brandId: brand.id,
        leadSource: 'instagram',
        customerName: 'Luis Pérez',
        customerPhone: '5598765432',
        eventDate: '2027-04-10',
        items: [{ serviceId, quantity: 1, unitPrice: 4000 }],
      });
      const titles = (list: { title: string }[]) =>
        list.map(({ title }) => title);
      const quoted = (await quotes.findPublic(quote.token)) as {
        rules: { title: string }[];
      };

      const { sale } = await contracts.getDetailByToken(
        await tokenOf(await sell()),
      );

      expect(titles(quoted.rules)).toEqual(['Anticipo', 'Espacio']);
      expect(titles(sale!.rules)).toEqual(titles(quoted.rules));
    });

    it('keeps the link and the brand of the quote it came from', async () => {
      const quote = await quotes.create({
        brandId: brand.id,
        leadSource: 'instagram',
        customerName: 'Luis Pérez',
        customerPhone: '5598765432',
        eventDate: '2027-04-10',
        startTime: '10:00',
        endTime: '12:00',
        items: [{ serviceId, quantity: 1, unitPrice: 4000 }],
      });
      await confirm.confirm({
        confirmationKey: randomUUID(),
        userId,
        quoteId: quote.id,
        deposit: { amount: 500, method: PAYMENT_METHOD.CASH },
      });
      await ds.getRepository(Brand).softDelete(brand.id);

      const detail = await contracts.getDetailByToken(quote.token);

      expect(detail.sale!.brand.name).toBe(brand.name);
      expect(detail.contract.total).toBe(4000);
    });

    it('never shows the client the source or the follow-ups', async () => {
      // Arrange
      const quote = await quotes.create({
        brandId: brand.id,
        leadSource: 'instagram',
        customerName: 'Luis Pérez',
        customerPhone: '5598765432',
        eventDate: '2027-04-10',
        startTime: '10:00',
        endTime: '12:00',
        items: [{ serviceId, quantity: 1, unitPrice: 4000 }],
      });
      await quotes.addFollowUp(
        quote.id,
        { reason: 'price', comment: 'está muy caro' },
        userId,
      );
      await confirm.confirm({
        confirmationKey: randomUUID(),
        userId,
        quoteId: quote.id,
        deposit: { amount: 500, method: PAYMENT_METHOD.CASH },
      });

      // Act
      const detail = await contracts.getDetailByToken(quote.token);

      // Assert
      expect(JSON.stringify(detail)).not.toMatch(
        /leadSource|instagram|ollowUp|muy caro/,
      );
    });

    it('adds nothing to older contracts', async () => {
      const contract = await legacy();

      const detail = await contracts.getDetailByToken(contract.token);

      expect(detail.sale).toBeUndefined();
    });
  });
});
