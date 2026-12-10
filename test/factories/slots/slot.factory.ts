import type { FactorizedAttrs } from '@jorgebodega/typeorm-factory';
import { Factory } from '@jorgebodega/typeorm-factory';
import { faker } from '@faker-js/faker';
import { DataSource } from 'typeorm';
import { Slot } from '../../../src/slots/entities/slot.entity';
import { SLOT_PERIOD } from '../../../src/slots/types/slot-period.types';
import { SLOT_STATUS } from '../../../src/slots/types/slot-status.types';
import { UserFactory } from '../user/user.factory';

// Each default slot falls on its own day: slots (event_date, period) is unique among
// non-deleted rows, and a random date repeats sooner or later.
let lastDaysAhead = 0;

export class SlotFactory extends Factory<Slot> {
  protected entity = Slot;
  protected dataSource: DataSource;

  constructor(dataSource: DataSource) {
    super();
    this.dataSource = dataSource;
  }

  protected attrs(): FactorizedAttrs<Slot> {
    lastDaysAhead += 1;
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + lastDaysAhead);
    return {
      eventDate: date.toISOString().slice(0, 10),
      period: faker.helpers.arrayElement<SLOT_PERIOD>(
        Object.values(SLOT_PERIOD),
      ),
      status: SLOT_STATUS.RESERVED,
    };
  }

  async create(attrs?: Partial<Slot>): Promise<Slot> {
    const slot = await this.make(attrs);
    return this.dataSource.getRepository(Slot).save(slot);
  }
}
