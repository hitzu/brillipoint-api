import { Check, Column, Entity, JoinColumn, ManyToOne } from 'typeorm';

import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { CatalogProduct } from './catalog-product.entity';
import { CatalogService } from './catalog-service.entity';

@Entity('catalog_service_components')
@Check(
  'chk_catalog_service_component_kind',
  '("product_id" IS NOT NULL AND "quantity" IS NOT NULL AND "quantity" > 0 AND "text" IS NULL) OR ("product_id" IS NULL AND "quantity" IS NULL AND "text" IS NOT NULL)',
)
export class ServiceComponent extends BaseTimeEntity {
  @Column('integer', { name: 'service_id' })
  serviceId!: number;

  @Column('integer', { name: 'product_id', nullable: true })
  productId: number | null = null;

  @Column('integer', { nullable: true })
  quantity: number | null = null;

  @Column('text', { nullable: true })
  text: string | null = null;

  @ManyToOne(() => CatalogService, (service) => service.components, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'service_id' })
  service?: CatalogService;

  @ManyToOne(() => CatalogProduct, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: CatalogProduct | null;
}
