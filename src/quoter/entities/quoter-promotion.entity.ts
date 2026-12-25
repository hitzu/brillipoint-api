import { Check, Column, Entity, JoinColumn, ManyToOne } from 'typeorm';

import { CatalogProduct } from '../../catalog/entities/catalog-product.entity';
import { CatalogService } from '../../catalog/entities/catalog-service.entity';
import { decimalTransformer } from '../../catalog/entities/decimal-transformer';
import { BaseTimeEntity } from '../../common/entities/base-time.entity';

export type QuoterPromotionType = 'percent' | 'amount' | 'gift';

// A shortcut for the quoter, unrelated to the brand promotions of contracts.
@Entity('quoter_promotions')
@Check(
  'chk_quoter_promotion_benefit',
  `("type" = 'percent' AND "value" IS NOT NULL AND "value" > 0 AND "value" <= 100 AND "gift_product_id" IS NULL AND "gift_service_id" IS NULL) OR ("type" = 'amount' AND "value" IS NOT NULL AND "value" > 0 AND "gift_product_id" IS NULL AND "gift_service_id" IS NULL) OR ("type" = 'gift' AND "value" IS NULL AND (("gift_product_id" IS NULL) <> ("gift_service_id" IS NULL)))`,
)
export class QuoterPromotion extends BaseTimeEntity {
  @Column('text')
  name!: string;

  @Column('text')
  type!: QuoterPromotionType;

  @Column('decimal', { nullable: true, transformer: decimalTransformer })
  value: number | null = null;

  @Column('integer', { name: 'gift_product_id', nullable: true })
  giftProductId: number | null = null;

  @Column('integer', { name: 'gift_service_id', nullable: true })
  giftServiceId: number | null = null;

  @Column('boolean', { default: true })
  active: boolean = true;

  @ManyToOne(() => CatalogProduct, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'gift_product_id' })
  giftProduct?: CatalogProduct | null;

  @ManyToOne(() => CatalogService, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'gift_service_id' })
  giftService?: CatalogService | null;
}
