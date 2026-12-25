import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';

import { Brand } from '../../brands/entities/brand.entity';
import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { OperationalRule } from './operational-rule.entity';

@Entity('operational_rule_brands')
@Unique(['ruleId', 'brandId'])
export class RuleBrand extends BaseTimeEntity {
  @Column('integer', { name: 'rule_id' })
  ruleId!: number;

  @Column('integer', { name: 'brand_id' })
  brandId!: number;

  @ManyToOne(() => OperationalRule, (rule) => rule.brands, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'rule_id' })
  rule?: OperationalRule;

  @ManyToOne(() => Brand, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'brand_id' })
  brand?: Brand;
}
