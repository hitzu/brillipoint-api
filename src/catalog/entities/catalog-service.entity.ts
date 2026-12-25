import { Column, Entity, OneToMany } from 'typeorm';

import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { decimalTransformer } from './decimal-transformer';
import { ServiceComponent } from './service-component.entity';

@Entity('catalog_services')
export class CatalogService extends BaseTimeEntity {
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

  @OneToMany(() => ServiceComponent, (component) => component.service)
  components?: ServiceComponent[];
}
