import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

import { AuthGuard } from '../auth/auth.guard';
import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { CatalogProduct } from '../catalog/entities/catalog-product.entity';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { AppDataSource as ds } from '../config/database/data-source';
import { TOKEN_TYPE } from '../common/types/token-type';
import { TokenService } from '../tokens/token.service';
import { QuoteTemplate } from './entities/quote-template.entity';
import { QuoterPromotion } from './entities/quoter-promotion.entity';
import { QuoteTemplatesService } from './quote-templates.service';
import { QuoteTemplatesController } from './quoter.controller';

type Row = { id: number; template_id?: number; item_id?: number };

describe('Deleting quote templates over HTTP', () => {
  let app: INestApplication<App>;
  let removedId: number;
  let keptId: number;
  const auth = { Authorization: 'Bearer good' };

  beforeEach(async () => {
    const productsRepo = ds.getRepository(CatalogProduct);
    const products = new CatalogProductsService(productsRepo);
    const services = new CatalogServicesService(
      ds.getRepository(CatalogService),
      productsRepo,
    );
    const templates = new QuoteTemplatesService(
      ds.getRepository(QuoteTemplate),
      products,
      services,
      ds.getRepository(QuoterPromotion),
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [QuoteTemplatesController],
      providers: [
        { provide: QuoteTemplatesService, useValue: templates },
        {
          provide: TokenService,
          useValue: {
            verifyToken: (t: string) =>
              t === 'good'
                ? Promise.resolve()
                : Promise.reject(new UnauthorizedException()),
            decodeToken: () => ({ type: TOKEN_TYPE.ACCESS }),
          },
        },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();

    const product = await products.create({
      name: 'Tattoos',
      description: 'Tattoos',
      suggestedPrice: 250,
    });
    const service = await services.create({
      name: 'Photobooth',
      description: 'Photobooth',
      suggestedPrice: 2900,
      components: [{ productId: product.id, quantity: 2 }],
    });
    const items = [
      {
        serviceId: service.id,
        quantity: 1,
        components: [{ productId: product.id, quantity: 1 }],
      },
    ];
    removedId = (await templates.create({ name: 'Removed', items })).id;
    keptId = (await templates.create({ name: 'Kept', items })).id;
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const remove = (id: number | string) =>
    http().delete(`/quoter/templates/${id}`);
  const rows = (table: string): Promise<Row[]> =>
    ds.query(`select * from ${table} order by id`);
  const snapshot = async () => ({
    templates: await rows('quote_templates'),
    items: await rows('quote_template_items'),
    components: await rows('quote_template_item_components'),
    products: await rows('catalog_products'),
    services: await rows('catalog_services'),
  });

  it('needs a session and deletes nothing without one', async () => {
    const before = await snapshot();
    await remove(removedId).expect(401);
    expect(await snapshot()).toEqual(before);
  });

  it('removes only that template and what hangs from it', async () => {
    const before = await snapshot();
    await remove(removedId).set(auth).expect(204);
    const after = await snapshot();

    expect(after.products).toEqual(before.products);
    expect(after.services).toEqual(before.services);
    expect(after.templates).toEqual(
      before.templates.filter((t) => t.id === keptId),
    );
    expect(before.items).toHaveLength(2);
    expect(after.items).toEqual(
      before.items.filter((i) => i.template_id === keptId),
    );
    expect(before.components).toHaveLength(2);
    expect(after.components).toEqual(
      before.components.filter((c) => c.item_id === after.items[0].id),
    );
  });

  it('answers 404 for a template that is already gone', async () => {
    await remove(removedId).set(auth).expect(204);
    const before = await snapshot();
    await remove(removedId).set(auth).expect(404);
    expect(await snapshot()).toEqual(before);
  });
});
