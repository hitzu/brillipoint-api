import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { BrandFactory } from '../../test/factories/brands/brands.factories';
import { UserFactory } from '../../test/factories/user/user.factory';
import { Booking } from '../bookings/entities/booking.entity';
import { Brand } from '../brands/entities/brand.entity';
import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { CatalogProduct } from '../catalog/entities/catalog-product.entity';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { Contract } from '../contracts/entities/contract.entity';
import { CONTRACT_TRANSPORT_STATUS } from '../contracts/types/contract-transport-status.types';
import { OperationalRule } from '../operational-rules/entities/operational-rule.entity';
import { RuleCategory } from '../operational-rules/entities/rule-category.entity';
import { RuleService } from '../operational-rules/entities/rule-service.entity';
import { OperationalRulesResolver } from '../operational-rules/operational-rules.resolver';
import { OperationalRulesService } from '../operational-rules/operational-rules.service';
import { RuleCategoriesService } from '../operational-rules/rule-categories.service';
import { User } from '../users/entities/user.entity';
import {
  CreateQuoteDto,
  QuoteFollowUpDto,
  UpdateQuoteDto,
} from './dto/quote.dto';
import { QuoteFollowUp } from './entities/quote-follow-up.entity';
import { Quote } from './entities/quote.entity';
import { validUntilFrom } from './quote-validity';
import { QuotesService } from './quotes.service';

describe('Quoter quotes', () => {
  let products: CatalogProductsService;
  let services: CatalogServicesService;
  let quotes: QuotesService;
  let brand: Brand;
  let author: User;

  beforeEach(async () => {
    const productsRepository = TestDataSource.getRepository(CatalogProduct);
    products = new CatalogProductsService(productsRepository);
    services = new CatalogServicesService(
      TestDataSource.getRepository(CatalogService),
      productsRepository,
    );
    quotes = new QuotesService(
      TestDataSource.getRepository(Quote),
      TestDataSource.getRepository(Brand),
      products,
      services,
      new OperationalRulesResolver(
        TestDataSource.getRepository(OperationalRule),
      ),
    );
    brand = await new BrandFactory(TestDataSource).create();
    author = await new UserFactory(TestDataSource).create();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const at = (iso: string) =>
    jest.useFakeTimers({
      now: new Date(iso),
      doNotFake: [
        'nextTick',
        'setImmediate',
        'clearImmediate',
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'queueMicrotask',
      ],
    });

  const seedCatalog = async () => {
    const tattoos = await products.create({
      name: 'Tatuajes temporales',
      description: 'Tatuajes',
      suggestedPrice: 250,
    });
    const keychain = await products.create({
      name: 'Llavero',
      description: 'Llavero',
      suggestedPrice: 20,
    });
    const album = await products.create({
      name: 'Álbum',
      description: 'Álbum',
      suggestedPrice: 500,
    });
    const photobooth = await services.create({
      name: 'Photobooth',
      description: 'Cabina',
      suggestedPrice: 2900,
      components: [{ productId: tattoos.id, quantity: 20 }],
    });
    return { tattoos, keychain, album, photobooth };
  };

  const offer = async () => {
    const catalog = await seedCatalog();
    const created = await quotes.create({
      brandId: brand.id,
      leadSource: 'instagram',
      customerName: 'Ana López',
      discounts: [{ type: 'amount', value: 100, label: 'Promo boda' }],
      items: [
        { serviceId: catalog.photobooth.id, quantity: 1, unitPrice: 2900 },
        { productId: catalog.album.id, quantity: 1, unitPrice: 500 },
      ],
    });
    return { ...catalog, created };
  };

  it('saves with only the customer name, with the breakdown and a public token', async () => {
    const { created, photobooth, tattoos, album } = await offer();

    expect(await quotes.findOne(created.id)).toMatchObject({
      token: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
      brandId: brand.id,
      brand: { name: brand.name },
      customerName: 'Ana López',
      customerPhone: null,
      customerEmail: null,
      eventDate: null,
      startTime: null,
      endTime: null,
      status: 'active',
      expired: false,
      discounts: [{ type: 'amount', value: 100, label: 'Promo boda' }],
      discountAmounts: [100],
      initial: 3400,
      savings: 100,
      total: 3300,
      items: [
        {
          serviceId: photobooth.id,
          name: 'Photobooth',
          quantity: 1,
          unitPrice: 2900,
          giftUnits: 0,
          total: 2900,
          components: [
            {
              productId: tattoos.id,
              name: 'Tatuajes temporales',
              quantity: 20,
              text: null,
            },
          ],
        },
        { productId: album.id, name: 'Álbum', total: 500, components: [] },
      ],
    });
  });

  it('accepts a date without schedule, and rejects a schedule without date or half of it', async () => {
    const { keychain } = await seedCatalog();
    const base = {
      brandId: brand.id,
      leadSource: 'facebook' as const,
      customerName: 'Ana',
      items: [{ productId: keychain.id, quantity: 1, unitPrice: 20 }],
    };

    await expect(
      quotes.create({ ...base, eventDate: '2027-02-14' }),
    ).resolves.toMatchObject({ eventDate: '2027-02-14', startTime: null });
    await expect(
      quotes.create({
        ...base,
        eventDate: '2027-02-14',
        startTime: '20:00',
        endTime: '01:00',
      }),
    ).resolves.toMatchObject({ startTime: '20:00', endTime: '01:00' });
    for (const schedule of [
      { startTime: '20:00', endTime: '23:00' },
      { eventDate: '2027-02-14', startTime: '20:00' },
    ]) {
      await expect(quotes.create({ ...base, ...schedule })).rejects.toThrow(
        new BadRequestException(EXCEPTION_RESPONSE.QUOTE_SCHEDULE_INVALID),
      );
    }
  });

  it('never creates a contract or a booking, even twice for the same event', async () => {
    const { keychain } = await seedCatalog();
    const same = {
      brandId: brand.id,
      leadSource: 'facebook' as const,
      customerName: 'Ana',
      eventDate: '2027-02-14',
      startTime: '18:00',
      endTime: '22:00',
      items: [{ productId: keychain.id, quantity: 1, unitPrice: 20 }],
    };

    const first = await quotes.create(same);
    const second = await quotes.create(same);
    await quotes.update(first.id, same);

    expect(second.token).not.toBe(first.token);
    expect(await TestDataSource.getRepository(Contract).count()).toBe(0);
    expect(await TestDataSource.getRepository(Booking).count()).toBe(0);
  });

  it('ends on the Mexico City day, 5 days by default', async () => {
    const createdAt = new Date('2027-01-10T16:00:00-06:00');
    expect([0, 1, 5].map((days) => validUntilFrom(createdAt, days))).toEqual([
      '2027-01-10',
      '2027-01-11',
      '2027-01-15',
    ]);
    // Already the 11th in UTC.
    expect(validUntilFrom(new Date('2027-01-11T05:59:00Z'), 0)).toBe(
      '2027-01-10',
    );

    at('2027-01-10T16:00:00-06:00');
    const { keychain } = await seedCatalog();
    const base = {
      brandId: brand.id,
      leadSource: 'facebook' as const,
      customerName: 'Ana',
      items: [{ productId: keychain.id, quantity: 1, unitPrice: 20 }],
    };
    const byDefault = await quotes.create(base);
    const todayOnly = await quotes.create({ ...base, days: 0 });

    expect(byDefault.validUntil).toBe('2027-01-15');
    expect(todayOnly).toMatchObject({
      validUntil: '2027-01-10',
      expired: false,
    });

    at('2027-01-11T00:00:00-06:00');
    expect(await quotes.findOne(todayOnly.id)).toMatchObject({
      expired: true,
    });
  });

  it('edits the same quote without moving its validity, even when expired', async () => {
    at('2027-01-10T16:00:00-06:00');
    const { created, keychain, photobooth } = await offer();
    at('2027-02-01T10:00:00-06:00');
    const [cabin] = created.items;

    const edited = await quotes.update(created.id, {
      brandId: brand.id,
      customerName: 'Ana López',
      customerPhone: '5512345678',
      items: [
        {
          id: cabin.id,
          serviceId: photobooth.id,
          quantity: 1,
          unitPrice: cabin.unitPrice,
        },
        { productId: keychain.id, quantity: 50, unitPrice: 20 },
      ],
    });

    expect(edited).toMatchObject({
      id: created.id,
      token: created.token,
      validUntil: '2027-01-15',
      expired: true,
      customerPhone: '5512345678',
      discounts: [],
      total: 3900,
      items: [{ id: cabin.id }, { name: 'Llavero', quantity: 50, total: 1000 }],
    });
    expect(edited.items).toHaveLength(2);
    expect(await TestDataSource.getRepository(Quote).count()).toBe(1);
  });

  it('keeps what was offered after the catalog changes and on later edits', async () => {
    const { created, photobooth, tattoos, album, keychain } = await offer();
    await products.update(album.id, {
      name: 'Álbum nuevo',
      suggestedPrice: 900,
      active: false,
    });
    await products.update(tattoos.id, { name: 'Stickers', active: false });
    await services.update(photobooth.id, {
      suggestedPrice: 5000,
      components: [{ productId: keychain.id, quantity: 1 }],
      active: false,
    });
    const offered = {
      total: 3300,
      items: [
        {
          name: 'Photobooth',
          unitPrice: 2900,
          components: [{ name: 'Tatuajes temporales', quantity: 20 }],
        },
        { name: 'Álbum', unitPrice: 500 },
      ],
    };

    expect(await quotes.findOne(created.id)).toMatchObject(offered);

    const [cabin, book] = created.items;
    const edited = await quotes.update(created.id, {
      brandId: brand.id,
      customerName: 'Ana López',
      discounts: created.discounts,
      items: [
        {
          id: cabin.id,
          serviceId: photobooth.id,
          quantity: 1,
          unitPrice: 2900,
          components: [{ productId: tattoos.id, quantity: 20 }],
        },
        { id: book.id, productId: album.id, quantity: 1, unitPrice: 500 },
      ],
    });

    expect(edited).toMatchObject(offered);
  });

  it('rejects newly added deactivated elements', async () => {
    const { created, keychain, photobooth } = await offer();
    const off = await products.create({
      name: 'Retirado',
      description: 'Retirado',
      suggestedPrice: 10,
    });
    await products.update(off.id, { active: false });
    const [cabin] = created.items;
    const save = (item: object) =>
      quotes.create({
        brandId: brand.id,
        leadSource: 'facebook',
        customerName: 'Ana',
        items: [{ quantity: 1, unitPrice: 10, ...item }],
      });
    const rejected = new BadRequestException(
      EXCEPTION_RESPONSE.QUOTE_ITEM_INVALID,
    );

    await expect(save({ productId: off.id })).rejects.toThrow(rejected);
    await expect(
      save({
        serviceId: photobooth.id,
        components: [{ productId: off.id, quantity: 1 }],
      }),
    ).rejects.toThrow(rejected);
    // Added to an already offered concept counts as added too.
    await expect(
      quotes.update(created.id, {
        brandId: brand.id,
        customerName: 'Ana',
        items: [
          {
            id: cabin.id,
            serviceId: photobooth.id,
            quantity: 1,
            unitPrice: 2900,
            components: [{ productId: off.id, quantity: 1 }],
          },
        ],
      }),
    ).rejects.toThrow(rejected);
    await services.update(photobooth.id, { active: false });
    await expect(save({ serviceId: photobooth.id })).rejects.toThrow(rejected);
    await expect(save({ productId: keychain.id })).resolves.toMatchObject({
      total: 10,
    });
  });

  it('rejects an item that is not part of the quote or changes its element', async () => {
    const { created, keychain } = await offer();
    const [cabin] = created.items;
    for (const item of [
      { id: cabin.id + 999, productId: keychain.id },
      { id: cabin.id, productId: keychain.id },
    ]) {
      await expect(
        quotes.update(created.id, {
          brandId: brand.id,
          customerName: 'Ana',
          items: [{ ...item, quantity: 1, unitPrice: 1 }],
        }),
      ).rejects.toThrow(
        new BadRequestException(EXCEPTION_RESPONSE.QUOTE_ITEM_INVALID),
      );
    }
    expect((await quotes.findOne(created.id)).total).toBe(3300);
  });

  it('requires brand, name, complete prices and valid quantities', async () => {
    const valid = {
      brandId: 1,
      leadSource: 'expo' as const,
      customerName: 'Ana',
      items: [{ productId: 1, quantity: 1, unitPrice: 0 }],
    };
    const errorsOf = async (input: object) =>
      (
        await validate(plainToInstance(CreateQuoteDto, input), {
          whitelist: true,
        })
      ).map((error) => error.property);

    expect(await errorsOf(valid)).toEqual([]);
    expect(await errorsOf({ ...valid, brandId: undefined })).toEqual([
      'brandId',
    ]);
    expect(await errorsOf({ ...valid, customerName: '   ' })).toEqual([
      'customerName',
    ]);
    expect(await errorsOf({ ...valid, items: [] })).toEqual(['items']);
    for (const item of [
      { unitPrice: null },
      { unitPrice: undefined },
      { quantity: 0 },
      { quantity: 1.5 },
    ]) {
      expect(
        await errorsOf({ ...valid, items: [{ ...valid.items[0], ...item }] }),
      ).toEqual(['items']);
    }
    expect(await errorsOf({ ...valid, eventDate: '2027-02-30' })).toEqual([
      'eventDate',
    ]);

    // Phone: exactly 10 digits; empty, blank or absent stays valid.
    for (const phone of ['5512345678', '', '   ', null]) {
      expect(await errorsOf({ ...valid, customerPhone: phone })).toEqual([]);
    }
    for (const phone of [
      '551234567',
      '55123456789',
      '55-1234-5678',
      'abcdefghij',
    ]) {
      expect(await errorsOf({ ...valid, customerPhone: phone })).toEqual([
        'customerPhone',
      ]);
    }

    // Editing never takes a validity period.
    const update = plainToInstance(UpdateQuoteDto, { ...valid, days: 9 });
    expect(
      await validate(update, { whitelist: true, forbidNonWhitelisted: true }),
    ).toHaveLength(1);

    await expect(quotes.create(valid)).rejects.toThrow(BadRequestException);
  });

  it('lists every quote, newest first, and searches by customer name', async () => {
    const { keychain } = await seedCatalog();
    const save = (customerName: string) =>
      quotes.create({
        brandId: brand.id,
        leadSource: 'facebook',
        customerName,
        items: [{ productId: keychain.id, quantity: 1, unitPrice: 20 }],
      });
    await save('Ana López');
    await save('Beto 100%');

    expect((await quotes.findAll()).map((row) => row.customerName)).toEqual([
      'Beto 100%',
      'Ana López',
    ]);
    expect(
      (await quotes.findAll('lóp')).map((row) => row.customerName),
    ).toEqual(['Ana López']);
    expect((await quotes.findAll('%')).map((row) => row.customerName)).toEqual([
      'Beto 100%',
    ]);
    await expect(quotes.findOne(999_999)).rejects.toThrow(
      new NotFoundException(EXCEPTION_RESPONSE.QUOTE_NOT_FOUND),
    );
  });

  const ruleBook = async () => {
    const rules = new OperationalRulesService(
      TestDataSource.getRepository(OperationalRule),
      TestDataSource.getRepository(RuleService),
    );
    const { id: categoryId } = await new RuleCategoriesService(
      TestDataSource.getRepository(RuleCategory),
    ).create({ name: 'Trato' });
    const add = async (title: string, productIds?: number[]) =>
      (
        await rules.create({
          title,
          content: `${title} content`,
          categoryId,
          modality: productIds ? 'specific' : 'global',
          productIds,
        })
      ).id;
    return { rules, add };
  };

  const publicView = async (token: string) =>
    (await quotes.findPublic(token)) as {
      rules: { title: string; content: string }[];
    };

  const titles = async (token: string) =>
    (await publicView(token)).rules.map((rule) => rule.title);

  it('renews from the day of the renewal, on the same link and offer', async () => {
    at('2027-01-10T16:00:00-06:00');
    const { created } = await offer();

    at('2027-01-13T10:00:00-06:00');
    expect(await quotes.renew(created.id, {})).toMatchObject({
      validUntil: '2027-01-18',
    });

    at('2027-01-19T10:00:00-06:00');
    await expect(quotes.findOne(created.id)).resolves.toMatchObject({
      expired: true,
    });
    at('2027-01-18T10:00:00-06:00');
    const renewed = await quotes.renew(created.id, { days: 5 });

    expect(renewed).toEqual({ ...created, validUntil: '2027-01-23' });
    expect(await quotes.renew(created.id, { days: 0 })).toMatchObject({
      validUntil: '2027-01-18',
      expired: false,
    });
    expect(await TestDataSource.getRepository(Quote).count()).toBe(1);
  });

  it('hides prices while cancelled and counts again from the reactivation', async () => {
    at('2027-01-10T16:00:00-06:00');
    const { created } = await offer();

    expect(
      await quotes.cancel(created.id, { reason: 'price' }, author.id),
    ).toMatchObject({
      status: 'cancelled',
    });
    expect(await quotes.findPublic(created.token)).toEqual({
      status: 'cancelled',
      brand: { name: brand.name, logoUrl: brand.logoUrl },
    });

    at('2027-02-01T10:00:00-06:00');
    expect(await quotes.reactivate(created.id, {})).toMatchObject({
      status: 'active',
      token: created.token,
      validUntil: '2027-02-06',
      expired: false,
      total: 3300,
    });
    await expect(
      quotes.cancel(999_999, { reason: 'price' }, author.id),
    ).rejects.toThrow(NotFoundException);
    await expect(quotes.renew(999_999, {})).rejects.toThrow(NotFoundException);
  });

  it('shows the whole offer publicly, without contact data, even expired', async () => {
    at('2027-01-10T16:00:00-06:00');
    const { keychain } = await seedCatalog();
    const created = await quotes.create({
      brandId: brand.id,
      leadSource: 'facebook',
      customerName: 'Ana',
      customerPhone: '5512345678',
      customerEmail: 'ana@example.com',
      eventDate: '2027-02-14',
      startTime: '18:00',
      endTime: '22:00',
      items: [
        {
          productId: keychain.id,
          quantity: 50,
          unitPrice: 20,
          giftUnits: 10,
        },
      ],
    });
    at('2027-03-01T10:00:00-06:00');

    const view = await quotes.findPublic(created.token);

    expect(view).toMatchObject({
      status: 'active',
      expired: true,
      validUntil: '2027-01-15',
      customerName: 'Ana',
      eventDate: '2027-02-14',
      startTime: '18:00',
      endTime: '22:00',
      initial: 1000,
      savings: 200,
      total: 800,
      items: [{ name: 'Llavero', quantity: 50, giftUnits: 10, total: 800 }],
      rules: [],
    });
    expect(JSON.stringify(view)).not.toMatch(
      /5512345678|ana@example|customerPhone|customerEmail|"id"|productId/,
    );
    await expect(
      quotes.findPublic('00000000-0000-4000-8000-000000000000'),
    ).rejects.toThrow(
      new NotFoundException(EXCEPTION_RESPONSE.QUOTE_NOT_FOUND),
    );
  });

  it('reads current rules for the offered contents, not the current catalog', async () => {
    at('2027-01-10T16:00:00-06:00');
    const { created, tattoos, keychain, album, photobooth } = await offer();
    const { rules, add } = await ruleBook();
    const general = await add('General');
    await add('Adults only', [tattoos.id]);
    await add('Keychains', [keychain.id]);
    await services.update(photobooth.id, {
      components: [{ productId: keychain.id, quantity: 1 }],
    });

    expect(await titles(created.token)).toEqual(['General', 'Adults only']);

    at('2027-03-01T10:00:00-06:00');
    await rules.update(general, { content: 'Edited' });
    expect((await publicView(created.token)).rules[0].content).toBe('Edited');
    await rules.update(general, { active: false });
    expect(await titles(created.token)).toEqual(['Adults only']);
    await rules.update(general, { active: true });
    await quotes.renew(created.id, {});
    expect(await titles(created.token)).toEqual(['General', 'Adults only']);

    await quotes.update(created.id, {
      brandId: brand.id,
      customerName: 'Ana López',
      items: [{ productId: album.id, quantity: 1, unitPrice: 500 }],
    });
    expect(await titles(created.token)).toEqual(['General']);
    await expect(quotes.findOne(created.id)).resolves.toMatchObject({
      total: 500,
    });
  });

  describe('lead source', () => {
    const errorsOf = async (dto: new () => object, input: object) =>
      (await validate(plainToInstance(dto, input))).map(
        (error) => error.property,
      );
    const valid = {
      brandId: 1,
      customerName: 'Ana',
      items: [{ productId: 1, quantity: 1, unitPrice: 0 }],
    };

    it.each([undefined, null, '', 'whatsapp'])(
      'rejects a new quote whose source is %j',
      async (leadSource) => {
        // Act
        const errors = await errorsOf(CreateQuoteDto, { ...valid, leadSource });

        // Assert
        expect(errors).toEqual(['leadSource']);
      },
    );

    it('accepts an edit that does not mention the source', async () => {
      // Act
      const errors = await errorsOf(UpdateQuoteDto, valid);

      // Assert
      expect(errors).toEqual([]);
    });

    it('rejects an edit with an unknown source', async () => {
      // Act
      const errors = await errorsOf(UpdateQuoteDto, {
        ...valid,
        leadSource: 'whatsapp',
      });

      // Assert
      expect(errors).toEqual(['leadSource']);
    });

    const edit = async (
      leadSource?: UpdateQuoteDto['leadSource'],
      stored: Quote['leadSource'] = 'instagram',
    ) => {
      const { created, album } = await offer();
      await TestDataSource.getRepository(Quote).update(created.id, {
        leadSource: stored,
      });
      return quotes.update(created.id, {
        brandId: brand.id,
        leadSource,
        customerName: 'Ana López',
        items: [{ productId: album.id, quantity: 1, unitPrice: 500 }],
      });
    };

    it('is corrected when editing', async () => {
      // Act
      const edited = await edit('past_event');

      // Assert
      expect(edited.leadSource).toBe('past_event');
    });

    it.each([undefined, null])(
      'survives an edit that sends %j',
      async (leadSource) => {
        // Act
        const edited = await edit(leadSource);

        // Assert
        expect(edited.leadSource).toBe('instagram');
      },
    );

    it('stays empty on an older quote edited without choosing one', async () => {
      // Act
      const edited = await edit(undefined, null);

      // Assert
      expect(edited.leadSource).toBeNull();
    });
  });

  describe('transport', () => {
    const { INCLUDED, PENDING_QUOTE, QUOTED } = CONTRACT_TRANSPORT_STATUS;
    type Transport = Pick<
      UpdateQuoteDto,
      'transportStatus' | 'transportAmount'
    >;
    const body = async (transport: Transport) => {
      const { album } = await seedCatalog();
      return {
        brandId: brand.id,
        leadSource: 'instagram' as const,
        customerName: 'Ana López',
        items: [{ productId: album.id, quantity: 1, unitPrice: 500 }],
        ...transport,
      };
    };
    const quoted = { transportStatus: QUOTED, transportAmount: 450.5 };

    it('starts pending, without an amount', async () => {
      // Act
      const created = await quotes.create(await body({}));

      // Assert
      expect(created).toMatchObject({
        transportStatus: PENDING_QUOTE,
        transportAmount: null,
      });
    });

    it.each([
      [{ transportStatus: INCLUDED }, INCLUDED, null],
      [quoted, QUOTED, 450.5],
    ])(
      'returns %j in the detail and the link, outside the total',
      async (transport, transportStatus, transportAmount) => {
        // Act
        const created = await quotes.create(await body(transport));

        // Assert
        const expected = { transportStatus, transportAmount, total: 500 };
        expect(await quotes.findOne(created.id)).toMatchObject(expected);
        expect(await quotes.findPublic(created.token)).toMatchObject(expected);
      },
    );

    it.each([
      [{}, quoted],
      [{ transportStatus: null, transportAmount: null }, quoted],
      [
        { transportStatus: INCLUDED },
        { transportStatus: INCLUDED, transportAmount: null },
      ],
      [
        { transportStatus: PENDING_QUOTE },
        { transportStatus: PENDING_QUOTE, transportAmount: null },
      ],
      [
        { transportStatus: QUOTED, transportAmount: 600 },
        { transportStatus: QUOTED, transportAmount: 600 },
      ],
    ])(
      'a quoted one edited with %j ends as %j',
      async (transport, expected) => {
        // Arrange
        const dto = await body(quoted);
        const { id } = await quotes.create(dto);

        // Act
        const edited = await quotes.update(id, {
          brandId: dto.brandId,
          customerName: dto.customerName,
          items: dto.items,
          ...transport,
        });

        // Assert
        expect(edited).toMatchObject(expected);
      },
    );

    it.each([
      { transportStatus: QUOTED },
      { transportStatus: QUOTED, transportAmount: null },
      { transportStatus: QUOTED, transportAmount: 0 },
      { transportStatus: INCLUDED, transportAmount: 450 },
      { transportStatus: PENDING_QUOTE, transportAmount: 450 },
      { transportAmount: 450 },
    ])('rejects %j when creating and editing', async (transport) => {
      // Arrange
      const dto = await body({});
      const { id } = await quotes.create(dto);
      const wrong = { ...dto, ...transport };

      // Act and assert
      await expect(quotes.create(wrong)).rejects.toThrow(BadRequestException);
      await expect(quotes.update(id, wrong)).rejects.toThrow(
        BadRequestException,
      );
      expect(await quotes.findAll()).toHaveLength(1);
      expect(await quotes.findOne(id)).toMatchObject({
        transportStatus: PENDING_QUOTE,
        transportAmount: null,
      });
    });

    it.each([
      [{ transportStatus: 'free' }, 'transportStatus'],
      [{ transportAmount: -1 }, 'transportAmount'],
      [{ transportAmount: 0.001 }, 'transportAmount'],
      [{ transportAmount: '450' }, 'transportAmount'],
    ])('does not accept %j', async (transport, field) => {
      // Arrange
      const input = {
        brandId: 1,
        leadSource: 'instagram',
        customerName: 'Ana',
        items: [{ productId: 1, quantity: 1, unitPrice: 0 }],
        ...transport,
      };

      // Act
      const errors = await Promise.all([
        validate(plainToInstance(CreateQuoteDto, input)),
        validate(plainToInstance(UpdateQuoteDto, input)),
      ]);

      // Assert
      expect(errors.map((rows) => rows.map((row) => row.property))).toEqual([
        [field],
        [field],
      ]);
    });
  });

  describe('follow-ups', () => {
    it.each([undefined, null, '', 'expensive'])(
      'rejects the reason %j',
      async (reason) => {
        // Act
        const errors = await validate(
          plainToInstance(QuoteFollowUpDto, { reason, comment: 'Caro' }),
        );

        // Assert
        expect(errors.map((error) => error.property)).toEqual(['reason']);
      },
    );

    it('stores a blank comment as none', () => {
      // Act
      const dto = plainToInstance(QuoteFollowUpDto, {
        reason: 'price',
        comment: '   ',
      });

      // Assert
      expect(dto.comment).toBeNull();
    });

    it('records what the client said without touching the quote', async () => {
      // Arrange
      const { created } = await offer();

      // Act
      const followed = await quotes.addFollowUp(
        created.id,
        { reason: 'other_service', comment: 'preferimos cabina' },
        author.id,
      );

      // Assert
      const entry = {
        id: expect.any(Number) as number,
        reason: 'other_service',
        comment: 'preferimos cabina',
        createdAt: expect.any(Date) as Date,
        author: `${author.firstName} ${author.lastName}`,
      };
      expect(followed).toEqual({
        ...created,
        lastFollowUp: entry,
        followUps: [entry],
      });
    });

    it('keeps earlier entries, newest first', async () => {
      // Arrange
      const { created } = await offer();
      const other = await new UserFactory(TestDataSource).create();
      await quotes.addFollowUp(created.id, { reason: 'price' }, author.id);

      // Act
      const followed = await quotes.addFollowUp(
        created.id,
        { reason: 'no_answer' },
        other.id,
      );

      // Assert
      expect(followed.followUps).toMatchObject([
        { reason: 'no_answer', author: `${other.firstName} ${other.lastName}` },
        { reason: 'price', author: `${author.firstName} ${author.lastName}` },
      ]);
    });

    it('keeps the author of an entry after their account is removed', async () => {
      // Arrange
      const { created } = await offer();
      await quotes.addFollowUp(created.id, { reason: 'price' }, author.id);

      // Act
      await TestDataSource.getRepository(User).softDelete(author.id);

      // Assert
      expect((await quotes.findOne(created.id)).lastFollowUp?.author).toBe(
        `${author.firstName} ${author.lastName}`,
      );
    });

    it('lists each quote with its own source and latest entry', async () => {
      // Arrange
      const { created, album } = await offer();
      const untouched = await quotes.create({
        brandId: brand.id,
        leadSource: 'referral',
        customerName: 'Beto',
        items: [{ productId: album.id, quantity: 1, unitPrice: 500 }],
      });
      await quotes.addFollowUp(created.id, { reason: 'price' }, author.id);
      await quotes.addFollowUp(created.id, { reason: 'date' }, author.id);

      // Act
      const rows = await quotes.findAll();

      // Assert
      expect(rows).toMatchObject([
        { id: untouched.id, leadSource: 'referral', lastFollowUp: null },
        {
          id: created.id,
          leadSource: 'instagram',
          lastFollowUp: { reason: 'date' },
        },
      ]);
    });

    it('is accepted on an expired quote, which stays expired', async () => {
      // Arrange
      const { created } = await offer();
      await TestDataSource.getRepository(Quote).update(created.id, {
        validUntil: '2020-01-01',
      });

      // Act
      const followed = await quotes.addFollowUp(
        created.id,
        { reason: 'comparing' },
        author.id,
      );

      // Assert
      expect(followed).toMatchObject({
        expired: true,
        validUntil: '2020-01-01',
        followUps: [{ reason: 'comparing' }],
      });
    });

    it('is accepted on a cancelled quote, which stays cancelled', async () => {
      // Arrange
      const { created } = await offer();
      await quotes.cancel(created.id, { reason: 'price' }, author.id);

      // Act
      const followed = await quotes.addFollowUp(
        created.id,
        { reason: 'other' },
        author.id,
      );

      // Assert
      expect(followed).toMatchObject({
        status: 'cancelled',
        followUps: [{ reason: 'other' }, { reason: 'price' }],
      });
    });

    it('fails on an unknown quote', async () => {
      // Act
      const attempt = quotes.addFollowUp(
        999_999,
        { reason: 'price' },
        author.id,
      );

      // Assert
      await expect(attempt).rejects.toThrow(
        new NotFoundException(EXCEPTION_RESPONSE.QUOTE_NOT_FOUND),
      );
    });

    it('stores why a quote was cancelled', async () => {
      // Arrange
      const { created } = await offer();

      // Act
      const cancelled = await quotes.cancel(
        created.id,
        { reason: 'price', comment: 'está muy caro' },
        author.id,
      );

      // Assert
      expect(cancelled).toMatchObject({
        status: 'cancelled',
        followUps: [{ reason: 'price', comment: 'está muy caro' }],
      });
    });

    it('does not cancel when the reason cannot be stored', async () => {
      // Arrange
      const { created } = await offer();

      // Act
      const attempt = quotes.cancel(created.id, { reason: 'price' }, 999_999);

      // Assert
      await expect(attempt).rejects.toThrow();
      expect((await quotes.findOne(created.id)).status).toBe('active');
      expect(await TestDataSource.getRepository(QuoteFollowUp).count()).toBe(0);
    });
  });
});
