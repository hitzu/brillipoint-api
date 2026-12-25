import { Check, Column, Entity, JoinColumn, ManyToOne } from 'typeorm';

import { CatalogProduct } from '../../catalog/entities/catalog-product.entity';
import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { ContractItem } from './contract-item.entity';

@Entity('contract_item_components')
@Check(
  'chk_contract_item_component_kind',
  '("product_id" IS NOT NULL AND "name" IS NOT NULL AND "quantity" IS NOT NULL AND "quantity" > 0 AND "text" IS NULL) OR ("product_id" IS NULL AND "name" IS NULL AND "quantity" IS NULL AND "text" IS NOT NULL)',
)
export class ContractItemComponent extends BaseTimeEntity {
  @Column('integer', { name: 'item_id' })
  itemId!: number;

  @Column('integer', { name: 'product_id', nullable: true })
  productId: number | null = null;

  @Column('text', { nullable: true })
  name: string | null = null;

  @Column('integer', { nullable: true })
  quantity: number | null = null;

  @Column('text', { nullable: true })
  text: string | null = null;

  @ManyToOne(() => ContractItem, (item) => item.components, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'item_id' })
  item?: ContractItem;

  @ManyToOne(() => CatalogProduct, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: CatalogProduct | null;
}
