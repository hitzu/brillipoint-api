import { Column, Entity } from 'typeorm';

import { BaseTimeEntity } from '../../common/entities/base-time.entity';

@Entity('operational_rule_categories')
export class RuleCategory extends BaseTimeEntity {
  @Column('text')
  name!: string;

  @Column('boolean', { default: true })
  active: boolean = true;

  @Column('integer', { name: 'sort_order', default: 0 })
  sortOrder!: number;
}
