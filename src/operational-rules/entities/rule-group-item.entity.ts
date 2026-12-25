import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';

import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { OperationalRule } from './operational-rule.entity';
import { RuleGroup } from './rule-group.entity';

@Entity('operational_rule_group_items')
@Unique(['groupId', 'ruleId'])
export class RuleGroupItem extends BaseTimeEntity {
  @Column('integer', { name: 'group_id' })
  groupId!: number;

  @Column('integer', { name: 'rule_id' })
  ruleId!: number;

  @ManyToOne(() => RuleGroup, (group) => group.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'group_id' })
  group?: RuleGroup;

  @ManyToOne(() => OperationalRule, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'rule_id' })
  rule?: OperationalRule;
}
