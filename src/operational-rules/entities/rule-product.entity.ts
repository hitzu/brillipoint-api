import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';

import { CatalogProduct } from '../../catalog/entities/catalog-product.entity';
import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { OperationalRule } from './operational-rule.entity';

@Entity('operational_rule_products')
@Unique(['ruleId', 'productId'])
export class RuleProduct extends BaseTimeEntity {
  @Column('integer', { name: 'rule_id' })
  ruleId!: number;

  @Column('integer', { name: 'product_id' })
  productId!: number;

  @ManyToOne(() => OperationalRule, (rule) => rule.products, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'rule_id' })
  rule?: OperationalRule;

  @ManyToOne(() => CatalogProduct, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: CatalogProduct;
}
