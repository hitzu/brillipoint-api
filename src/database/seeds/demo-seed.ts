import { DataSource } from 'typeorm';

import { BookingsService } from '../../bookings/bookings.service';
import { BOOKING_PURPOSE } from '../../bookings/constants/booking_purpose.enum';
import { Booking } from '../../bookings/entities/booking.entity';
import {
  BOOKING_SCHEDULE_UTC_OFFSET,
  localDateOf,
} from '../../bookings/schedule/day-segments';
import { BrandsService } from '../../brands/brands.service';
import { Brand } from '../../brands/entities/brand.entity';
import { CatalogProductsService } from '../../catalog/catalog-products.service';
import { CatalogServicesService } from '../../catalog/catalog-services.service';
import { CatalogProduct } from '../../catalog/entities/catalog-product.entity';
import { CatalogService } from '../../catalog/entities/catalog-service.entity';
import { StoragePort } from '../../common/storage/storage.port';
import { ContractsService } from '../../contracts/contracts.service';
import { ContractExtra } from '../../contracts/entities/contract-extra.entity';
import { ContractPackage } from '../../contracts/entities/contract-package.entity';
import { ContractSlot } from '../../contracts/entities/contract-slot.entity';
import { Contract } from '../../contracts/entities/contract.entity';
import { PAYMENT_METHOD } from '../../contracts/types/payment-method.types';
import { Event } from '../../events/entities/event.entity';
import { Extra } from '../../extras/entities/extra.entity';
import { ExtrasService } from '../../extras/extras.service';
import { EXTRA_STATUS } from '../../extras/types/extras-status.types';
import { OperationalRule } from '../../operational-rules/entities/operational-rule.entity';
import { OperationalRulesResolver } from '../../operational-rules/operational-rules.resolver';
import { PackageProduct } from '../../packages/entities/package-product.entity';
import { Package } from '../../packages/entities/package.entity';
import { PackagesService } from '../../packages/packages.service';
import { PACKAGE_STATUS } from '../../packages/types/packages-status.types';
import { Payment } from '../../payments/entities/payment.entity';
import { PaymentsService } from '../../payments/payments.service';
import { PromotionPackage } from '../../promotions/entities/promotion-package.entity';
import { Promotion } from '../../promotions/entities/promotion.entity';
import { PromotionsService } from '../../promotions/promotions.service';
import { Quote } from '../../quoter/entities/quote.entity';
import { QuotesService } from '../../quoter/quotes.service';
import { Slot } from '../../slots/entities/slot.entity';
import { USER_ROLE } from '../../users/constants/user_role.enum';
import { User } from '../../users/entities/user.entity';
import { UserService } from '../../users/user.service';
import { assertLocalTarget, type LocalTarget } from './production-seed';

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const EVENT_LEAD_DAYS = 60;
const DEMO_DATABASE = /^bookandsign_(staging|e2e)(_[a-z0-9]+)*$/;

/**
 * Fictional and always the same, so a failing scenario points at the code and
 * not at the data. Only the event date moves. See docs/demo-data.md.
 */
export const DEMO = {
  user: {
    role: USER_ROLE.ADMIN,
    firstName: 'Staff',
    lastName: 'Demo',
    email: 'staff@demo.example.com',
    password: 'demo-staff-password',
    phone: '5555550100',
  },
  brand: {
    name: 'Marca Demo',
    phoneNumber: '5555550101',
    email: 'marca@demo.example.com',
  },
  package: { name: 'Paquete Demo', basePrice: 4000 },
  extra: { name: 'Extra Demo', description: 'Extra de prueba', price: 500 },
  contract: {
    sku: 'DEMO-0001',
    clientName: 'Cliente Demo',
    clientPhone: '5555550102',
    clientEmail: 'cliente@demo.example.com',
  },
  deposit: { amount: 1000, method: PAYMENT_METHOD.TRANSFER },
  event: {
    title: 'Evento Demo',
    venueName: 'Salón Demo',
    startTime: '16:00',
    endTime: '20:00',
  },
} as const;

/** An allowlist, so no other local database can be seeded or recreated. */
export function assertDemoTarget(target: LocalTarget): void {
  if (target.stage === 'test') {
    throw new Error('NODE_ENV=test drops the schema on connect.');
  }
  assertLocalTarget(target);
  if (!DEMO_DATABASE.test(target.database)) {
    throw new Error(
      `Demo data only goes to bookandsign_staging or bookandsign_e2e, received: ${target.database}`,
    );
  }
}

/**
 * Every step finds or creates its own row, so a second run duplicates nothing
 * and a run that stopped halfway is completed by the next one.
 */
export async function seedDemo(ds: DataSource, now: Date): Promise<void> {
  const users = new UserService(ds.getRepository(User));
  const user =
    (await users.findUserByEmail(DEMO.user.email)) ??
    (await users.createNewUser({ ...DEMO.user }));

  const brand =
    (await ds.getRepository(Brand).findOneBy({ name: DEMO.brand.name })) ??
    (await new BrandsService(ds.getRepository(Brand)).create({
      ...DEMO.brand,
    }));

  const contract =
    (await ds.getRepository(Contract).findOneBy({ sku: DEMO.contract.sku })) ??
    (await createContract(ds, user.id, brand.id));

  if (
    !(await ds.getRepository(Payment).existsBy({ contractId: contract.id }))
  ) {
    await buildContractsService(ds).createPayment(contract.id, {
      ...DEMO.deposit,
      receivedAt: now,
    });
  }

  await scheduleEvent(ds, contract.id, now);
}

async function createContract(ds: DataSource, userId: number, brandId: number) {
  const packages = ds.getRepository(Package);
  const { name: packageName, basePrice } = DEMO.package;
  const demoPackage =
    (await packages.findOneBy({ brandId, name: packageName })) ??
    (await new PackagesService(
      packages,
      ds.getRepository(PackageProduct),
    ).create({
      brandId,
      name: packageName,
      basePrice,
      status: PACKAGE_STATUS.ACTIVE,
    }));

  const extras = ds.getRepository(Extra);
  const demoExtra =
    (await extras.findOneBy({ brandId, name: DEMO.extra.name })) ??
    (await new ExtrasService(extras).create({
      ...DEMO.extra,
      brandId,
      status: EXTRA_STATUS.ACTIVE,
    }));

  return buildContractsService(ds).createContract({
    ...DEMO.contract,
    userId,
    brandId,
    packages: [{ packageId: demoPackage.id, quantity: 1, clientRef: 'demo' }],
    extras: [{ extraId: demoExtra.id, quantity: 1, packageClientRef: 'demo' }],
  });
}

async function scheduleEvent(
  ds: DataSource,
  contractId: number,
  now: Date,
): Promise<void> {
  const repository = ds.getRepository(Booking);
  const existing = await repository.findOneBy({ contractId });
  if (existing && existing.serviceStartsAt > now) return;

  const { title, venueName, startTime, endTime } = DEMO.event;
  const eventDate = localDateOf(now.getTime() + EVENT_LEAD_DAYS * DAY_IN_MS);
  const at = (time: string) =>
    new Date(`${eventDate}T${time}:00${BOOKING_SCHEDULE_UTC_OFFSET}`);
  const schedule = {
    scheduleType: 'exact' as const,
    eventDate,
    serviceStartsAt: at(startTime),
    serviceEndsAt: at(endTime),
    title,
    venueName,
    purpose: BOOKING_PURPOSE.EVENT,
  };

  const bookings = new BookingsService(repository, ds.getRepository(Contract));
  if (existing) {
    await bookings.reschedule(existing.id, schedule);
  } else {
    await bookings.create({ ...schedule, contractId });
  }
}

/**
 * Built by hand because booting AppModule would also start its scheduled jobs.
 */
function buildContractsService(ds: DataSource): ContractsService {
  const products = new CatalogProductsService(ds.getRepository(CatalogProduct));
  const quotes = new QuotesService(
    ds.getRepository(Quote),
    ds.getRepository(Brand),
    products,
    new CatalogServicesService(
      ds.getRepository(CatalogService),
      ds.getRepository(CatalogProduct),
    ),
    new OperationalRulesResolver(ds.getRepository(OperationalRule)),
  );
  return new ContractsService(
    ds,
    // The demo deposit has no receipt, so storage is never reached.
    new PaymentsService(ds.getRepository(Payment), {} as StoragePort),
    new PromotionsService(
      ds.getRepository(Promotion),
      ds.getRepository(PromotionPackage),
    ),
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
}
