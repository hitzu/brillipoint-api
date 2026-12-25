import { Column, Entity, OneToMany } from 'typeorm';

import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { RuleGroupItem } from './rule-group-item.entity';

@Entity('operational_rule_groups')
export class RuleGroup extends BaseTimeEntity {
  @Column('text')
  name!: string;

  @Column('boolean', { default: true })
  active: boolean = true;

  @OneToMany(() => RuleGroupItem, (item) => item.group)
  items?: RuleGroupItem[];
}
