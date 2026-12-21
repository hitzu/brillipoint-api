import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';

import { Event } from '../../events/entities/event.entity';
import { BaseTimeEntity } from '../../common/entities/base-time.entity';

@Entity('sessions')
@Index('IDX_sessions_event_id', ['eventId'])
@Index('IDX_sessions_event_id_session_number', ['eventId', 'sessionNumber'])
@Index('UQ_sessions_session_token', ['sessionToken'], { unique: true })
export class Session extends BaseTimeEntity {
  @Column('uuid', { name: 'session_token', unique: true })
  sessionToken!: string;

  @Column('integer', { name: 'event_id' })
  eventId!: number;

  /**
   * Number the photobooth assigns to the session (per event, starting at 1).
   * Set once at creation and never recomputed here; not unique on purpose so a
   * late upload with a repeated number is still stored.
   */
  @Column('integer', { name: 'session_number', nullable: true })
  sessionNumber!: number | null;

  @Column('varchar', { length: 20, default: 'active' })
  status!: 'active' | 'complete';

  @Column('integer', { name: 'photo_count', default: 0 })
  photoCount!: number;

  @Column('timestamptz', { name: 'completed_at', nullable: true })
  completedAt!: Date | null;

  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'event_id' })
  event?: Event | null;
}
