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
import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { QuoteTemplateItemComponent } from './quote-template-item-component.entity';
import { QuoteTemplate } from './quote-template.entity';

// Holds no prices on purpose: loading a template takes the current ones.
@Entity('quote_template_items')
@Check(
  'chk_quote_template_item_target',
  '(("product_id" IS NULL) <> ("service_id" IS NULL)) AND "quantity" > 0 AND ("service_id" IS NOT NULL OR NOT "custom_components")',
)
export class QuoteTemplateItem extends BaseTimeEntity {
  @Column('integer', { name: 'template_id' })
  templateId!: number;

  @Column('integer', { name: 'product_id', nullable: true })
  productId: number | null = null;

  @Column('integer', { name: 'service_id', nullable: true })
  serviceId: number | null = null;

  @Column('integer')
  quantity!: number;

  // false: the service's current contents apply.
  @Column('boolean', { name: 'custom_components', default: false })
  customComponents: boolean = false;

  @ManyToOne(() => QuoteTemplate, (template) => template.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'template_id' })
  template?: QuoteTemplate;

  @ManyToOne(() => CatalogProduct, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'product_id' })
  product?: CatalogProduct | null;

  @ManyToOne(() => CatalogService, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_id' })
  service?: CatalogService | null;

  @OneToMany(() => QuoteTemplateItemComponent, (component) => component.item, {
    cascade: ['insert'],
  })
  components?: QuoteTemplateItemComponent[];
}
