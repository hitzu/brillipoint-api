import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';

import { CatalogService } from '../../catalog/entities/catalog-service.entity';
import { BaseTimeEntity } from '../../common/entities/base-time.entity';
import { OperationalRule } from './operational-rule.entity';

@Entity('operational_rule_services')
@Unique(['ruleId', 'serviceId'])
export class RuleService extends BaseTimeEntity {
  @Column('integer', { name: 'rule_id' })
  ruleId!: number;

  @Column('integer', { name: 'service_id' })
  serviceId!: number;

  @ManyToOne(() => OperationalRule, (rule) => rule.services, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'rule_id' })
  rule?: OperationalRule;

  @ManyToOne(() => CatalogService, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_id' })
  service?: CatalogService;
}
