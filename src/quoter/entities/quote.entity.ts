import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';

import { Brand } from '../../brands/entities/brand.entity';
import { decimalTransformer } from '../../catalog/entities/decimal-transformer';
import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { CONTRACT_TRANSPORT_STATUS } from '../../contracts/types/contract-transport-status.types';
import type { Adjustment } from '../calculate-quote';
import { LEAD_SOURCES, type LeadSource } from '../lead-tracking';
import type { QuoteFollowUp } from './quote-follow-up.entity';
import { QuoteItem } from './quote-item.entity';

// Expired is not a status: it follows from `validUntil`.
export type QuoteStatus = 'active' | 'cancelled';

export type OfferedDiscount = Adjustment & { label?: string };

@Entity('quotes')
export class Quote extends BaseTimeEntity {
  @Index('UQ_quotes_token', { unique: true })
  @Column('uuid')
  token!: string;

  @Column('integer', { name: 'brand_id' })
  brandId!: number;

  @Column('text', { name: 'customer_name' })
  customerName!: string;

  @Column('text', { name: 'customer_phone', nullable: true })
  customerPhone: string | null = null;

  @Column('text', { name: 'customer_email', nullable: true })
  customerEmail: string | null = null;

  /** Null on quotes saved before it was asked. */
  @Column('enum', {
    name: 'lead_source',
    enum: LEAD_SOURCES,
    enumName: 'quote_lead_source',
    nullable: true,
  })
  leadSource: LeadSource | null = null;

  @Column('date', { name: 'event_date', nullable: true })
  eventDate: string | null = null;

  @Column('time', { name: 'start_time', nullable: true })
  startTime: string | null = null;

  @Column('time', { name: 'end_time', nullable: true })
  endTime: string | null = null;

  /** Last civil day, in Mexico City, on which the prices hold. */
  @Column('date', { name: 'valid_until' })
  validUntil!: string;

  @Column('enum', {
    enum: ['active', 'cancelled'],
    enumName: 'quote_status',
    default: 'active',
  })
  status: QuoteStatus = 'active';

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
  savings!: number;

  @Column('numeric', {
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
  })
  total!: number;

  @Column('enum', {
    name: 'transport_status',
    enum: CONTRACT_TRANSPORT_STATUS,
    enumName: 'quote_transport_status',
    default: CONTRACT_TRANSPORT_STATUS.PENDING_QUOTE,
  })
  transportStatus: CONTRACT_TRANSPORT_STATUS =
    CONTRACT_TRANSPORT_STATUS.PENDING_QUOTE;

  /** Approximate, and never part of `total`. Only set when quoted. */
  @Column('numeric', {
    name: 'transport_amount',
    precision: 18,
    scale: 2,
    transformer: decimalTransformer,
    nullable: true,
  })
  transportAmount: number | null = null;

  @ManyToOne(() => Brand, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'brand_id' })
  brand?: Brand;

  @OneToMany(() => QuoteItem, (item) => item.quote)
  items?: QuoteItem[];

  /** Not a column: the sale this quote became, attached when read. */
  contractId?: number | null;

  /** Not a column: newest first, attached for internal reads only. */
  followUps?: QuoteFollowUp[];
}
