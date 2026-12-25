import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';

import { BrandFactory } from '../../test/factories/brands/brands.factories';
import { AuthGuard } from '../auth/auth.guard';
import { Brand } from '../brands/entities/brand.entity';
import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { CatalogProduct } from '../catalog/entities/catalog-product.entity';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { AppDataSource as ds } from '../config/database/data-source';
import { OperationalRule } from '../operational-rules/entities/operational-rule.entity';
import { OperationalRulesResolver } from '../operational-rules/operational-rules.resolver';
import { TokenService } from '../tokens/token.service';
import { Quote } from './entities/quote.entity';
import { businessDate, validUntilFrom } from './quote-validity';
import { QuotesController } from './quotes.controller';
import { QuotesService } from './quotes.service';

describe('Quoter quotes over HTTP', () => {
  let app: INestApplication<App>;
  let brand: Brand;
  let productId: number;
  const auth = { Authorization: 'Bearer good' };

  beforeEach(async () => {
    const productsRepo = ds.getRepository(CatalogProduct);
    const products = new CatalogProductsService(productsRepo);
    const services = new CatalogServicesService(
      ds.getRepository(CatalogService),
      productsRepo,
    );
    const quotes = new QuotesService(
      ds.getRepository(Quote),
      ds.getRepository(Brand),
      products,
      services,
      new OperationalRulesResolver(ds.getRepository(OperationalRule)),
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [QuotesController],
      providers: [
        { provide: QuotesService, useValue: quotes },
        {
          provide: TokenService,
          useValue: {
            verifyToken: (t: string) =>
              t === 'good'
                ? Promise.resolve()
                : Promise.reject(new UnauthorizedException()),
            decodeToken: () => ({}),
          },
        },
        { provide: APP_GUARD, useClass: AuthGuard },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: false,
      }),
    );
    await app.init();
    brand = await new BrandFactory(ds).create();
    productId = (
      await products.create({
        name: 'Album',
        description: 'Album',
        suggestedPrice: 500,
      })
    ).id;
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const body = (extra: object = {}) => ({
    brandId: brand.id,
    customerName: 'Ana',
    customerPhone: '5512345678',
    customerEmail: 'ana@example.com',
    items: [{ productId, quantity: 1, unitPrice: 500 }],
    ...extra,
  });
  const create = async (extra: object = {}) => {
    const res = await http().post('/quoter/quotes').set(auth).send(body(extra));
    expect(res.status).toBe(201);
    return res.body as { id: number; token: string; validUntil: string };
  };

  it('every seller endpoint needs a session; public does not', async () => {
    const q = await create();
    const calls = [
      () => http().post('/quoter/quotes').send(body()),
      () => http().get('/quoter/quotes'),
      () => http().get(`/quoter/quotes/${q.id}`),
      () => http().put(`/quoter/quotes/${q.id}`).send(body()),
      () => http().post(`/quoter/quotes/${q.id}/renew`).send({}),
      () => http().post(`/quoter/quotes/${q.id}/reactivate`).send({}),
      () => http().post(`/quoter/quotes/${q.id}/cancel`),
      () => http().get('/quoter/quotes').set('Authorization', 'Bearer bad'),
    ];
    for (const call of calls) expect((await call()).status).toBe(401);
    expect((await http().get(`/quoter/quotes/public/${q.token}`)).status).toBe(
      200,
    );
  });

  it('public body has no contact data or ids; cancelled has no prices', async () => {
    const q = await create();
    let res = await http().get(`/quoter/quotes/public/${q.token}`);
    expect(JSON.stringify(res.body)).not.toMatch(
      /5512345678|ana@example|customerPhone|customerEmail|"id"|brandId|productId|serviceId|"token"|phoneNumber/,
    );
    await http().post(`/quoter/quotes/${q.id}/cancel`).set(auth).expect(200);
    res = await http().get(`/quoter/quotes/public/${q.token}`);
    expect(Object.keys(res.body as object).sort()).toEqual(['brand', 'status']);
  });

  it('rejects guessed or malformed tokens', async () => {
    await create();
    await http().get('/quoter/quotes/public/1').expect(400);
    await http()
      .get('/quoter/quotes/public/00000000-0000-4000-8000-000000000000')
      .expect(404);
  });

  it.each([{ days: -1 }, { days: 366 }, { days: 1.5 }, { days: '5' }])(
    'rejects validity %j',
    async (extra) => {
      await http()
        .post('/quoter/quotes')
        .set(auth)
        .send(body(extra))
        .expect(400);
    },
  );

  it('repeated search parameter is not a server error', async () => {
    const res = await http().get('/quoter/quotes?search=a&search=b').set(auth);
    expect(res.status).toBeLessThan(500);
  });

  it('null discount entry is not a server error', async () => {
    const res = await http()
      .post('/quoter/quotes')
      .set(auth)
      .send(body({ discounts: [null] }));
    expect(res.status).toBeLessThan(500);
  });

  it('a removed brand does not break the seller list', async () => {
    await create();
    await ds.getRepository(Brand).softDelete(brand.id);
    expect((await http().get('/quoter/quotes').set(auth)).status).toBe(200);
  });

  it('a removed brand does not break the shared link', async () => {
    const q = await create();
    await ds.getRepository(Brand).softDelete(brand.id);
    expect((await http().get(`/quoter/quotes/public/${q.token}`)).status).toBe(
      200,
    );
  });

  it('the Mexico City day ends at 06:00 UTC', () => {
    expect(businessDate(new Date('2027-01-11T05:59:59.999Z'))).toBe(
      '2027-01-10',
    );
    expect(businessDate(new Date('2027-01-11T06:00:00.000Z'))).toBe(
      '2027-01-11',
    );
    expect(validUntilFrom(new Date('2027-01-11T05:00:00Z'), 0)).toBe(
      '2027-01-10',
    );
    expect(validUntilFrom(new Date('2028-02-28T18:00:00Z'), 1)).toBe(
      '2028-02-29',
    );
  });
});
