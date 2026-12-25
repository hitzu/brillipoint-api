import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { BrandFactory } from '../../test/factories/brands/brands.factories';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { Product } from '../products/entities/product.entity';
import { CatalogProductsService } from './catalog-products.service';
import { CatalogServicesService } from './catalog-services.service';
import { UpdateCatalogProductDto } from './dto/update-catalog-product.dto';
import { CatalogProduct } from './entities/catalog-product.entity';
import { CatalogService } from './entities/catalog-service.entity';

describe('Catalog', () => {
  let products: CatalogProductsService;
  let services: CatalogServicesService;

  beforeEach(() => {
    products = new CatalogProductsService(
      TestDataSource.getRepository(CatalogProduct),
    );
    services = new CatalogServicesService(
      TestDataSource.getRepository(CatalogService),
      TestDataSource.getRepository(CatalogProduct),
    );
  });

  const createProduct = (name: string, suggestedPrice: number | null = 100) =>
    products.create({
      name,
      description: `${name} description`,
      suggestedPrice,
    });

  const createGlitterBar = async () => {
    const tattoos = await createProduct('Tatuajes temporales', 250);
    const glitter = await createProduct('Glitter cosmético', 180);
    const service = await services.create({
      name: 'Glitter Bar móvil — 30 minutos',
      description: 'Barra móvil',
      suggestedPrice: 1500,
      components: [
        { productId: tattoos.id, quantity: 20 },
        { productId: glitter.id, quantity: 1 },
        { text: '1 persona atendiendo' },
      ],
    });
    return { tattoos, glitter, service };
  };

  describe('products', () => {
    it('starts empty even when the previous catalog has products', async () => {
      const brand = await new BrandFactory(TestDataSource).create();
      await TestDataSource.getRepository(Product).insert({
        name: 'Legacy product',
        brandId: brand.id,
      });

      expect(await products.findAll({})).toEqual([]);
      expect(await services.findAll({})).toEqual([]);
    });

    it('registers, edits and finds a product without a brand', async () => {
      const created = await createProduct('Tatuajes temporales', 250);

      await products.update(created.id, {
        description: 'Hipoalergénicos',
        suggestedPrice: 300,
      });

      const found = await products.findAll({ q: 'tatuajes' });
      expect(found).toEqual([
        {
          id: created.id,
          name: 'Tatuajes temporales',
          description: 'Hipoalergénicos',
          suggestedPrice: 300,
          active: true,
        },
      ]);
    });

    it('keeps an optional suggested price as null', async () => {
      const created = await createProduct('Sin precio', null);

      expect((await products.findOne(created.id)).suggestedPrice).toBeNull();
    });

    it('rejects null on required fields when editing', async () => {
      const dto = plainToInstance(UpdateCatalogProductDto, {
        name: null,
        description: null,
        active: null,
      });

      const errors = await validate(dto);

      expect(errors.map((error) => error.property).sort()).toEqual([
        'active',
        'description',
        'name',
      ]);
    });

    it('fails on an unknown product', async () => {
      await expect(products.findOne(999)).rejects.toThrow(NotFoundException);
      await expect(products.update(999, { name: 'x' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('services', () => {
    it('keeps links, quantities, text and its own price when reopened', async () => {
      const { tattoos, glitter, service } = await createGlitterBar();

      const reopened = await services.findOne(service.id);

      expect(reopened.suggestedPrice).toBe(1500);
      expect(
        reopened.components.map(({ productId, quantity, text, product }) => ({
          productId,
          quantity,
          text,
          name: product?.name ?? null,
        })),
      ).toEqual([
        {
          productId: tattoos.id,
          quantity: 20,
          text: null,
          name: 'Tatuajes temporales',
        },
        {
          productId: glitter.id,
          quantity: 1,
          text: null,
          name: 'Glitter cosmético',
        },
        {
          productId: null,
          quantity: null,
          text: '1 persona atendiendo',
          name: null,
        },
      ]);
      expect(await products.findAll({ q: 'atendiendo' })).toEqual([]);
      expect(await products.findAll({})).toHaveLength(2);
    });

    it('does not recalculate its price when components or prices change', async () => {
      const { tattoos, service } = await createGlitterBar();

      await products.update(tattoos.id, { suggestedPrice: 999 });
      await services.update(service.id, {
        components: [{ productId: tattoos.id, quantity: 50 }],
      });

      const reopened = await services.findOne(service.id);
      expect(reopened.suggestedPrice).toBe(1500);
      expect(reopened.components).toHaveLength(1);
      expect(reopened.components[0].quantity).toBe(50);
      expect((await products.findOne(tattoos.id)).suggestedPrice).toBe(999);
    });

    it('keeps the components when an edit does not send them', async () => {
      const { service } = await createGlitterBar();

      await services.update(service.id, { name: 'Glitter Bar' });

      expect((await services.findOne(service.id)).components).toHaveLength(3);
    });

    it.each([
      ['both a product and a text', { text: 'x', quantity: 1 }, true],
      ['neither a product nor a text', {}, false],
      ['a blank text', { text: '   ' }, false],
      ['a zero quantity', { quantity: 0 }, true],
      ['a negative quantity', { quantity: -1 }, true],
      ['a product without quantity', {}, true],
      ['a text with quantity', { text: 'x', quantity: 2 }, false],
    ])(
      'rejects a component with %s and saves nothing',
      async (_case, component, withProduct) => {
        const product = await createProduct('Glitter');
        const { service } = await createGlitterBar();
        const invalid = withProduct
          ? { ...component, productId: product.id }
          : component;

        await expect(
          services.create({
            name: 'Invalid',
            description: 'Invalid',
            components: [invalid],
          }),
        ).rejects.toThrow(
          new BadRequestException(EXCEPTION_RESPONSE.CATALOG_COMPONENT_INVALID),
        );
        await expect(
          services.update(service.id, { components: [invalid] }),
        ).rejects.toThrow(BadRequestException);

        expect(await services.findAll({})).toHaveLength(1);
        expect((await services.findOne(service.id)).components).toHaveLength(3);
      },
    );

    it('rejects a component that references an unknown product', async () => {
      await expect(
        services.create({
          name: 'Invalid',
          description: 'Invalid',
          components: [{ productId: 999, quantity: 1 }],
        }),
      ).rejects.toThrow(
        new BadRequestException(EXCEPTION_RESPONSE.CATALOG_PRODUCT_NOT_FOUND),
      );
      expect(await services.findAll({})).toEqual([]);
    });
  });

  describe('sale availability', () => {
    it('blocks a service with an inactive product but keeps it editable', async () => {
      const { tattoos, service } = await createGlitterBar();

      await products.update(tattoos.id, { active: false });

      const blocked = await services.findOne(service.id);
      expect(blocked.active).toBe(true);
      expect(blocked.availableForSale).toBe(false);
      expect(blocked.unavailableReasons).toEqual(['INACTIVE_PRODUCT']);
      expect(blocked.components).toHaveLength(3);
      expect(blocked.components[0].product?.active).toBe(false);
      expect(await services.findAll({ availableForSale: true })).toEqual([]);
      expect(await services.findAll({})).toHaveLength(1);
      expect(
        (await products.findAll({ availableForSale: true })).map((p) => p.name),
      ).toEqual(['Glitter cosmético']);

      await services.update(service.id, { name: 'Edited while blocked' });
      expect((await services.findOne(service.id)).name).toBe(
        'Edited while blocked',
      );
    });

    it('is available again after reactivating the product', async () => {
      const { tattoos, service } = await createGlitterBar();

      await products.update(tattoos.id, { active: false });
      await products.update(tattoos.id, { active: true });

      const restored = await services.findOne(service.id);
      expect(restored.availableForSale).toBe(true);
      expect(restored.unavailableReasons).toEqual([]);
    });

    it('is available again after removing the inactive product', async () => {
      const { tattoos, glitter, service } = await createGlitterBar();

      await products.update(tattoos.id, { active: false });
      await services.update(service.id, {
        components: [{ productId: glitter.id, quantity: 1 }],
      });

      expect((await services.findOne(service.id)).availableForSale).toBe(true);
    });

    it('reports every cause for an inactive service', async () => {
      const { tattoos, service } = await createGlitterBar();

      await services.update(service.id, { active: false });
      await products.update(tattoos.id, { active: false });

      expect((await services.findOne(service.id)).unavailableReasons).toEqual([
        'SERVICE_INACTIVE',
        'INACTIVE_PRODUCT',
      ]);
    });
  });
});
