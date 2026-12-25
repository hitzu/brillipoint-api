import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';

import { CatalogProduct } from '../../catalog/entities/catalog-product.entity';
import { CatalogService } from '../../catalog/entities/catalog-service.entity';
import { decimalTransformer } from '../../catalog/entities/decimal-transformer';
import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { QuoteItemComponent } from './quote-item-component.entity';
import { OfferedDiscount, Quote } from './quote.entity';

// A copy of what was offered. The catalog ids only serve to resolve rules.
@Entity('quote_items')
@Check(
  'chk_quote_item_target',
  '(("product_id" IS NULL) <> ("service_id" IS NULL)) AND "quantity" > 0',
)
export class QuoteItem extends BaseTimeEntity {
  @Column('integer', { name: 'quote_id' })
  quoteId!: number;

  @Column('integer')
  position!: number;

  @Column('integer', { name: 'product_id', nullable: true })
  productId: number | null = null;

  @Column('integer', { name: 'service_id', nullable: true })
  serviceId: number | null = null;

  @Column('text')
  name!: string;

  @Column('integer')
  quantity!: number;

  @Column('numeric', {
    name: 'unit_price',
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  unitPrice!: number;

  @Column('integer', { name: 'gift_units', default: 0 })
  giftUnits: number = 0;

  @Column('boolean', { default: false })
  promotional: boolean = false;

  @Column('jsonb', { default: [] })
  discounts: OfferedDiscount[] = [];

  @Column('jsonb', { name: 'discount_amounts', default: [] })
  discountAmounts: number[] = [];

  @Column('numeric', {
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  initial!: number;

  @Column('numeric', {
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  gift!: number;

  @Column('numeric', {
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  total!: number;

  @ManyToOne(() => Quote, (quote) => quote.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'quote_id' })
  quote?: Quote;

  @ManyToOne(() => CatalogProduct, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: CatalogProduct | null;

  @ManyToOne(() => CatalogService, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_id' })
  service?: CatalogService | null;

  @OneToMany(() => QuoteItemComponent, (component) => component.item, {
    cascade: ['insert'],
  })
  components?: QuoteItemComponent[];
}
