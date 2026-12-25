import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';

import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { RuleBrand } from './rule-brand.entity';
import { RuleCategory } from './rule-category.entity';
import { RuleProduct } from './rule-product.entity';
import { RuleService } from './rule-service.entity';

export const RULE_MODALITIES = ['global', 'specific'] as const;
export type RuleModality = (typeof RULE_MODALITIES)[number];

@Entity('operational_rules')
@Check(
  'chk_operational_rule_modality',
  "\"modality\" IN ('global', 'specific')",
)
export class OperationalRule extends BaseTimeEntity {
  @Column('text')
  title!: string;

  @Column('text')
  content!: string;

  @Column('text', { nullable: true })
  example: string | null = null;

  @Column('text', { nullable: true })
  summary: string | null = null;

  @Column('integer', { name: 'category_id' })
  categoryId!: number;

  @Column('text')
  modality!: RuleModality;

  @Column('boolean', { default: true })
  active: boolean = true;

  @ManyToOne(() => RuleCategory, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category?: RuleCategory;

  @OneToMany(() => RuleBrand, (assignment) => assignment.rule)
  brands?: RuleBrand[];

  @OneToMany(() => RuleService, (assignment) => assignment.rule)
  services?: RuleService[];

  @OneToMany(() => RuleProduct, (assignment) => assignment.rule)
  products?: RuleProduct[];
}
