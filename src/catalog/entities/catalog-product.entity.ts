import { Column, Entity } from 'typeorm';

import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { decimalTransformer } from './decimal-transformer';

@Entity('catalog_products')
export class CatalogProduct extends BaseTimeEntity {
  @Column('text')
  name!: string;

  @Column('text')
  description!: string;

  @Column('decimal', {
    name: 'suggested_price',
    nullable: true,
    transformer: decimalTransformer,
  })
  suggestedPrice: number | null = null;

  @Column('boolean', { default: true })
  active: boolean = true;
}
