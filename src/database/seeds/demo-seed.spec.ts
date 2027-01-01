import * as bcrypt from 'bcrypt';

import { localDateOf } from '../../bookings/schedule/day-segments';
import { Booking } from '../../bookings/entities/booking.entity';
import { Brand } from '../../brands/entities/brand.entity';
import { AppDataSource as ds } from '../../config/database/data-source';
import { Contract } from '../../contracts/entities/contract.entity';
import { Extra } from '../../extras/entities/extra.entity';
import { Package } from '../../packages/entities/package.entity';
import { Payment } from '../../payments/entities/payment.entity';
import { User } from '../../users/entities/user.entity';
import { assertDemoTarget, DEMO, seedDemo } from './demo-seed';

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const TODAY = new Date('2027-01-01T18:00:00Z');

const ENTITIES = [User, Brand, Package, Extra, Contract, Payment, Booking];

const countRows = () =>
  Promise.all(ENTITIES.map((entity) => ds.getRepository(entity).count()));

describe('assertDemoTarget', () => {
  const target = {
    stage: 'local',
    host: 'localhost',
    database: 'bookandsign_staging',
  };

  it.each([
    'bookandsign_staging',
    'bookandsign_e2e',
    'bookandsign_e2e_issue_33',
  ])('accepts the local demo database %s', (database) => {
    expect(() => assertDemoTarget({ ...target, database })).not.toThrow();
  });

  it.each([
    'bookandsign_dev',
    'bookandsign_dev_issue_33',
    'bookandsign_test',
    'postgres',
    'bookandsign_staging_prod',
    'bookandsign_staging"; DROP',
  ])('refuses the database %s', (database) => {
    expect(() => assertDemoTarget({ ...target, database })).toThrow();
  });

  it('refuses a remote host', () => {
    expect(() =>
      assertDemoTarget({ ...target, host: 'db.example.com' }),
    ).toThrow('loopback');
  });

  it.each(['test', 'production', 'prod'])('refuses the %s stage', (stage) => {
    expect(() => assertDemoTarget({ ...target, stage })).toThrow('NODE_ENV');
  });
});

describe('seedDemo', () => {
  it('creates a staff user and a contract with a deposit and a future event', async () => {
    await seedDemo(ds, TODAY);

    const user = await ds
      .getRepository(User)
      .findOneByOrFail({ email: DEMO.user.email });
    expect(await bcrypt.compare(DEMO.user.password, user.password)).toBe(true);

    const contract = await ds
      .getRepository(Contract)
      .findOneByOrFail({ sku: DEMO.contract.sku });
    expect(contract).toMatchObject({
      userId: user.id,
      clientName: DEMO.contract.clientName,
    });
    expect(Number(contract.total)).toBe(
      DEMO.package.basePrice + DEMO.extra.price,
    );

    const payment = await ds
      .getRepository(Payment)
      .findOneByOrFail({ contractId: contract.id });
    expect(Number(payment.amount)).toBe(DEMO.deposit.amount);

    const booking = await ds
      .getRepository(Booking)
      .findOneByOrFail({ contractId: contract.id });
    expect(booking.eventDate).toBe('2027-03-02');
    expect(localDateOf(booking.serviceStartsAt.getTime())).toBe('2027-03-02');
    expect(booking.serviceStartsAt.getTime()).toBeGreaterThan(TODAY.getTime());
  });

  it('does not duplicate or move anything when it runs twice', async () => {
    await seedDemo(ds, TODAY);

    await seedDemo(ds, new Date(TODAY.getTime() + DAY_IN_MS));

    expect(await countRows()).toEqual(ENTITIES.map(() => 1));
    const [booking] = await ds.getRepository(Booking).find();
    expect(booking.eventDate).toBe('2027-03-02');
  });

  it('moves the event forward once its date has passed', async () => {
    await seedDemo(ds, TODAY);

    await seedDemo(ds, new Date(TODAY.getTime() + 90 * DAY_IN_MS));

    const bookings = await ds.getRepository(Booking).find();
    expect(bookings).toHaveLength(1);
    expect(bookings[0].eventDate).toBe('2027-05-31');
  });

  it('completes a seed that stopped halfway', async () => {
    await seedDemo(ds, TODAY);
    await ds.getRepository(Payment).createQueryBuilder().delete().execute();
    await ds.getRepository(Booking).createQueryBuilder().delete().execute();

    await seedDemo(ds, TODAY);

    expect(await ds.getRepository(Contract).count()).toBe(1);
    expect(await ds.getRepository(Payment).count()).toBe(1);
    expect(await ds.getRepository(Booking).count()).toBe(1);
  });
});
