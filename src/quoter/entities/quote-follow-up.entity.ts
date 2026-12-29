import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';

import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { User } from '../../users/entities/user.entity';
import { FOLLOW_UP_REASONS, type FollowUpReason } from '../lead-tracking';
import { Quote } from './quote.entity';

/** What the client answered. Internal: it never reaches the public link. */
@Entity('quote_follow_ups')
export class QuoteFollowUp extends BaseTimeEntity {
  @Index('IDX_quote_follow_ups_quote')
  @Column('integer', { name: 'quote_id' })
  quoteId!: number;

  @Column('enum', {
    enum: FOLLOW_UP_REASONS,
    enumName: 'quote_follow_up_reason',
  })
  reason!: FollowUpReason;

  @Column('text', { nullable: true })
  comment: string | null = null;

  @Column('integer', { name: 'author_id' })
  authorId!: number;

  @ManyToOne(() => Quote, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quote_id' })
  quote?: Quote;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'author_id' })
  author?: User;
}
