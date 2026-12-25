import { Column, Entity, JoinColumn, ManyToOne, OneToMany } from 'typeorm';

import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { QuoteTemplateItem } from './quote-template-item.entity';
import { QuoterPromotion } from './quoter-promotion.entity';

@Entity('quote_templates')
export class QuoteTemplate extends BaseTimeEntity {
  @Column('text')
  name!: string;

  @Column('boolean', { default: true })
  active: boolean = true;

  @Column('int', { name: 'expo_promotion_id', nullable: true })
  expoPromotionId?: number | null;

  @ManyToOne(() => QuoterPromotion, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'expo_promotion_id' })
  expoPromotion?: QuoterPromotion | null;

  @Column('int', { name: 'expo_gift_units', nullable: true })
  expoGiftUnits?: number | null;

  @OneToMany(() => QuoteTemplateItem, (item) => item.template, {
    cascade: ['insert'],
  })
  items?: QuoteTemplateItem[];
}
