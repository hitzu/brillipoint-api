import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { CatalogProduct } from '../catalog/entities/catalog-product.entity';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { CreateQuoteTemplateDto } from './dto/quote-template.dto';
import { QuoteTemplateItemComponent } from './entities/quote-template-item-component.entity';
import { QuoteTemplateItem } from './entities/quote-template-item.entity';
import { QuoteTemplate } from './entities/quote-template.entity';
import { QuoterPromotion } from './entities/quoter-promotion.entity';
import { QuoteTemplatesService } from './quote-templates.service';
import { QuoterPromotionsService } from './quoter-promotions.service';

describe('Quoter templates and promotions', () => {
  let products: CatalogProductsService;
  let services: CatalogServicesService;
  let templates: QuoteTemplatesService;
  let promotions: QuoterPromotionsService;

  beforeEach(() => {
    const productsRepository = TestDataSource.getRepository(CatalogProduct);
    products = new CatalogProductsService(productsRepository);
    services = new CatalogServicesService(
      TestDataSource.getRepository(CatalogService),
      productsRepository,
    );
    templates = new QuoteTemplatesService(
      TestDataSource.getRepository(QuoteTemplate),
      products,
      services,
      TestDataSource.getRepository(QuoterPromotion),
    );
    promotions = new QuoterPromotionsService(
      TestDataSource.getRepository(QuoterPromotion),
      products,
      services,
    );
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
    const photobooth = await services.create({
      name: 'Photobooth',
      description: 'Cabina',
      suggestedPrice: 2900,
      components: [{ productId: tattoos.id, quantity: 20 }],
    });
    return { tattoos, keychain, photobooth };
  };

  describe('template Expo promotion', () => {
    const percent = () =>
      promotions.create({ name: '10% Photobooth', type: 'percent', value: 10 });
    const gift = async () => {
      const { keychain, photobooth } = await seedCatalog();
      const promotion = await promotions.create({
        name: 'Llaveros de regalo',
        type: 'gift',
        giftProductId: keychain.id,
      });
      return { promotion, photobooth };
    };

    it('saves the promotion chosen for a template', async () => {
      // Arrange
      const promotion = await percent();

      // Act
      const created = await templates.create({
        name: 'Boda',
        items: [],
        expoPromotionId: promotion.id,
      });

      // Assert
      expect(await templates.findOne(created.id)).toMatchObject({
        expoPromotionId: promotion.id,
        expoGiftUnits: null,
      });
    });

    it('keeps a template without a promotion working', async () => {
      // Arrange
      const input = { name: 'Boda', items: [] };

      // Act
      const created = await templates.create(input);

      // Assert
      expect(created).toMatchObject({
        expoPromotionId: null,
        expoGiftUnits: null,
      });
    });

    const retypedGiftTemplate = async () => {
      const { promotion } = await gift();
      const template = await templates.create({
        name: 'Boda',
        items: [],
        expoPromotionId: promotion.id,
        expoGiftUnits: 50,
      });
      await promotions.update(promotion.id, { type: 'percent', value: 10 });
      return { promotion, template };
    };

    it('reports no units once the promotion stops being a gift', async () => {
      // Arrange
      const { template } = await retypedGiftTemplate();

      // Act
      const found = await templates.findOne(template.id);

      // Assert
      expect(found.expoGiftUnits).toBeNull();
    });

    it('saves the same promotion again after it stops being a gift', async () => {
      // Arrange
      const { promotion, template } = await retypedGiftTemplate();

      // Act
      const updated = await templates.update(template.id, {
        expoPromotionId: promotion.id,
      });

      // Assert
      expect(updated).toMatchObject({
        expoPromotionId: promotion.id,
        expoGiftUnits: null,
      });
    });

    it('saves how many units a gift promotion gives away', async () => {
      // Arrange
      const { promotion } = await gift();

      // Act
      const created = await templates.create({
        name: 'Boda',
        items: [],
        expoPromotionId: promotion.id,
        expoGiftUnits: 50,
      });

      // Assert
      expect(created.expoGiftUnits).toBe(50);
    });

    it('changes the promotion and drops the gift units', async () => {
      // Arrange
      const { promotion } = await gift();
      const other = await percent();
      const created = await templates.create({
        name: 'Boda',
        items: [],
        expoPromotionId: promotion.id,
        expoGiftUnits: 50,
      });

      // Act
      const updated = await templates.update(created.id, {
        expoPromotionId: other.id,
      });

      // Assert
      expect(updated).toMatchObject({
        expoPromotionId: other.id,
        expoGiftUnits: null,
      });
    });

    it('removes the promotion from a template', async () => {
      // Arrange
      const { promotion } = await gift();
      const created = await templates.create({
        name: 'Boda',
        items: [],
        expoPromotionId: promotion.id,
        expoGiftUnits: 50,
      });

      // Act
      const updated = await templates.update(created.id, {
        expoPromotionId: null,
      });

      // Assert
      expect(updated).toMatchObject({
        expoPromotionId: null,
        expoGiftUnits: null,
      });
    });

    it('keeps the promotion when another field is updated', async () => {
      // Arrange
      const { promotion } = await gift();
      const created = await templates.create({
        name: 'Boda',
        items: [],
        expoPromotionId: promotion.id,
        expoGiftUnits: 50,
      });

      // Act
      const updated = await templates.update(created.id, { name: 'XV' });

      // Assert
      expect(updated).toMatchObject({
        expoPromotionId: promotion.id,
        expoGiftUnits: 50,
      });
    });

    it('rejects a promotion that does not exist', async () => {
      // Arrange
      const input = { name: 'Boda', items: [], expoPromotionId: 999 };

      // Act
      const result = templates.create(input);

      // Assert
      await expect(result).rejects.toMatchObject({
        response: EXCEPTION_RESPONSE.QUOTER_PROMOTION_NOT_FOUND,
      });
    });

    it('rejects a gift promotion without units', async () => {
      // Arrange
      const { promotion } = await gift();

      // Act
      const result = templates.create({
        name: 'Boda',
        items: [],
        expoPromotionId: promotion.id,
      });

      // Assert
      await expect(result).rejects.toMatchObject({
        response: EXCEPTION_RESPONSE.QUOTE_TEMPLATE_PROMOTION_INVALID,
      });
    });

    it('rejects gift units on a promotion that is not a gift', async () => {
      // Arrange
      const promotion = await percent();

      // Act
      const result = templates.create({
        name: 'Boda',
        items: [],
        expoPromotionId: promotion.id,
        expoGiftUnits: 5,
      });

      // Assert
      await expect(result).rejects.toMatchObject({
        response: EXCEPTION_RESPONSE.QUOTE_TEMPLATE_PROMOTION_INVALID,
      });
    });

    it('rejects gift units without a promotion', async () => {
      // Arrange
      const created = await templates.create({ name: 'Boda', items: [] });

      // Act
      const result = templates.update(created.id, { expoGiftUnits: 5 });

      // Assert
      await expect(result).rejects.toMatchObject({
        response: EXCEPTION_RESPONSE.QUOTE_TEMPLATE_PROMOTION_INVALID,
      });
    });

    it('keeps the reference when the promotion is deactivated', async () => {
      // Arrange
      const promotion = await percent();
      const created = await templates.create({
        name: 'Boda',
        items: [],
        expoPromotionId: promotion.id,
      });

      // Act
      await promotions.update(promotion.id, { active: false });

      // Assert
      expect(await templates.findOne(created.id)).toMatchObject({
        expoPromotionId: promotion.id,
      });
    });
  });

  describe('templates', () => {
    it('keeps items and custom contents, and reads current prices', async () => {
      const { keychain, photobooth } = await seedCatalog();
      const created = await templates.create({
        name: 'Boda',
        items: [
          {
            serviceId: photobooth.id,
            quantity: 1,
            components: [{ text: '2 horas' }],
          },
          { productId: keychain.id, quantity: 50 },
        ],
      });
      await services.update(photobooth.id, { suggestedPrice: 3200 });

      const loaded = await templates.findOne(created.id);

      expect(loaded.items).toMatchObject([
        {
          serviceId: photobooth.id,
          quantity: 1,
          components: [{ text: '2 horas' }],
          service: { suggestedPrice: 3200 },
          unavailableReasons: [],
        },
        {
          productId: keychain.id,
          quantity: 50,
          components: null,
          product: { suggestedPrice: 20 },
          unavailableReasons: [],
        },
      ]);
    });

    it('does not accept prices or benefits', async () => {
      const dto = plainToInstance(CreateQuoteTemplateDto, {
        name: 'Boda',
        discounts: [{ type: 'percent', value: 10 }],
        items: [{ productId: 1, quantity: 1, unitPrice: 10, giftUnits: 1 }],
      });

      expect(await validate(dto, { whitelist: true })).toEqual([]);
      expect(dto).not.toHaveProperty('discounts');
      expect(dto.items[0]).not.toHaveProperty('unitPrice');
      expect(dto.items[0]).not.toHaveProperty('giftUnits');
    });

    it('flags blocked items without changing the template', async () => {
      const { tattoos, keychain, photobooth } = await seedCatalog();
      const created = await templates.create({
        name: 'Boda',
        items: [
          { serviceId: photobooth.id, quantity: 1 },
          {
            serviceId: photobooth.id,
            quantity: 1,
            components: [{ productId: keychain.id, quantity: 1 }],
          },
          { productId: keychain.id, quantity: 5 },
        ],
      });
      await products.update(tattoos.id, { active: false });
      await products.update(keychain.id, { active: false });

      const blocked = await templates.findOne(created.id);

      expect(blocked.items.map((item) => item.unavailableReasons)).toEqual([
        ['INACTIVE_PRODUCT'],
        ['INACTIVE_PRODUCT'],
        ['PRODUCT_INACTIVE'],
      ]);

      await products.update(tattoos.id, { active: true });
      await products.update(keychain.id, { active: true });
      const recovered = await templates.findOne(created.id);
      expect(recovered.items.map((item) => item.unavailableReasons)).toEqual([
        [],
        [],
        [],
      ]);
    });

    it('renames, deactivates and replaces items', async () => {
      const { keychain, photobooth } = await seedCatalog();
      const created = await templates.create({
        name: 'Boda',
        items: [{ serviceId: photobooth.id, quantity: 1 }],
      });

      const renamed = await templates.update(created.id, {
        name: 'XV',
        active: false,
      });
      expect(renamed).toMatchObject({ name: 'XV', active: false });
      expect(renamed.items).toHaveLength(1);

      const replaced = await templates.update(created.id, {
        items: [{ productId: keychain.id, quantity: 2 }],
      });
      expect(replaced.items).toMatchObject([{ productId: keychain.id }]);
      expect(await templates.findAll()).toHaveLength(1);
    });

    it('removes a template with its items and custom contents', async () => {
      // Arrange
      const { keychain, photobooth } = await seedCatalog();
      const created = await templates.create({
        name: 'Boda',
        items: [
          {
            serviceId: photobooth.id,
            quantity: 1,
            components: [
              { text: '2 horas' },
              { productId: keychain.id, quantity: 3 },
            ],
          },
          { productId: keychain.id, quantity: 50 },
        ],
      });
      const other = await templates.create({
        name: 'XV',
        items: [{ productId: keychain.id, quantity: 1 }],
      });

      // Act
      await templates.remove(created.id);

      // Assert
      expect(await TestDataSource.getRepository(QuoteTemplate).count()).toBe(1);
      expect(
        await TestDataSource.getRepository(QuoteTemplateItem).count(),
      ).toBe(1);
      expect(
        await TestDataSource.getRepository(QuoteTemplateItemComponent).count(),
      ).toBe(0);
      await expect(templates.findOne(other.id)).resolves.toMatchObject({
        name: 'XV',
      });
    });

    it('keeps products, services and promotions when a template is removed', async () => {
      // Arrange
      const { keychain, photobooth } = await seedCatalog();
      const promotion = await promotions.create({
        name: '10% Photobooth',
        type: 'percent',
        value: 10,
      });
      const created = await templates.create({
        name: 'Boda',
        items: [{ serviceId: photobooth.id, quantity: 1 }],
        expoPromotionId: promotion.id,
      });

      // Act
      await templates.remove(created.id);

      // Assert
      expect(await TestDataSource.getRepository(CatalogProduct).count()).toBe(
        2,
      );
      expect(await TestDataSource.getRepository(CatalogService).count()).toBe(
        1,
      );
      expect(await promotions.findOne(promotion.id)).toMatchObject({
        id: promotion.id,
      });
      expect(keychain.id).toBeDefined();
    });

    it('answers not found when removing a template that does not exist', async () => {
      // Act
      const removal = templates.remove(999);

      // Assert
      await expect(removal).rejects.toThrow(
        new NotFoundException(EXCEPTION_RESPONSE.QUOTE_TEMPLATE_NOT_FOUND),
      );
    });

    it('rejects items that are not exactly one existing element', async () => {
      const { keychain, photobooth } = await seedCatalog();
      const save = (item: object) =>
        templates.create({ name: 'x', items: [{ quantity: 1, ...item }] });

      for (const item of [
        {},
        { productId: keychain.id, serviceId: photobooth.id },
        { productId: keychain.id, components: [] },
      ]) {
        await expect(save(item)).rejects.toThrow(
          new BadRequestException(
            EXCEPTION_RESPONSE.QUOTE_TEMPLATE_ITEM_INVALID,
          ),
        );
      }
      await expect(save({ productId: 999 })).rejects.toThrow(
        BadRequestException,
      );
      await expect(save({ serviceId: 999 })).rejects.toThrow(
        BadRequestException,
      );
      await expect(templates.findOne(999)).rejects.toThrow(NotFoundException);
      expect(await templates.findAll()).toEqual([]);
    });
  });

  describe('promotions', () => {
    it('creates each benefit, edits it and toggles it', async () => {
      const { keychain, photobooth } = await seedCatalog();
      const percent = await promotions.create({
        name: '10%',
        type: 'percent',
        value: 10,
      });
      await promotions.create({ name: '$200', type: 'amount', value: 200 });
      await promotions.create({
        name: 'Llavero',
        type: 'gift',
        giftProductId: keychain.id,
      });

      const changed = await promotions.update(percent.id, {
        type: 'gift',
        giftServiceId: photobooth.id,
      });
      expect(changed).toMatchObject({
        type: 'gift',
        value: null,
        giftServiceId: photobooth.id,
        unavailableReasons: [],
      });
      expect(
        await promotions.update(percent.id, { active: false }),
      ).toMatchObject({ active: false, giftServiceId: photobooth.id });
      expect(await promotions.findAll()).toHaveLength(3);
    });

    it('applies a benefit field sent without its type', async () => {
      const { keychain } = await seedCatalog();
      const { id } = await promotions.create({
        name: 'Diez',
        type: 'percent',
        value: 10,
      });

      expect(await promotions.update(id, { value: 15 })).toMatchObject({
        type: 'percent',
        value: 15,
      });
      await expect(
        promotions.update(id, { giftProductId: keychain.id }),
      ).rejects.toThrow(
        new BadRequestException(EXCEPTION_RESPONSE.QUOTER_PROMOTION_INVALID),
      );
    });

    it('shows why a gift cannot be applied', async () => {
      const { tattoos, keychain, photobooth } = await seedCatalog();
      await promotions.create({
        name: 'A',
        type: 'gift',
        giftServiceId: photobooth.id,
      });
      await promotions.create({
        name: 'B',
        type: 'gift',
        giftProductId: keychain.id,
      });
      await products.update(tattoos.id, { active: false });
      await products.update(keychain.id, { active: false });

      expect(
        (await promotions.findAll()).map((p) => p.unavailableReasons),
      ).toEqual([['INACTIVE_PRODUCT'], ['PRODUCT_INACTIVE']]);
    });

    it('rejects mixed or incomplete benefits', async () => {
      const { keychain, photobooth } = await seedCatalog();
      for (const benefit of [
        { type: 'percent' as const },
        { type: 'percent' as const, value: 101 },
        { type: 'amount' as const, value: 0 },
        { type: 'amount' as const, value: 1, giftProductId: keychain.id },
        { type: 'gift' as const },
        {
          type: 'gift' as const,
          giftProductId: keychain.id,
          giftServiceId: photobooth.id,
        },
      ]) {
        await expect(
          promotions.create({ name: 'x', ...benefit }),
        ).rejects.toThrow(
          new BadRequestException(EXCEPTION_RESPONSE.QUOTER_PROMOTION_INVALID),
        );
      }
      expect(await promotions.findAll()).toEqual([]);
    });
  });
});
