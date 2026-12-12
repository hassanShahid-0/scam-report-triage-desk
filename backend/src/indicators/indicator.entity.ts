import { Column, Entity, Index, ManyToMany, Relation, Unique } from 'typeorm';
import { BaseEntity } from '../common/base.entity';
import { IndicatorType } from '../common/enums';
import type { Report } from '../reports/entities/report.entity';

/**
 * One row per distinct identifier (phone, account, URL...). Many reports can
 * point at the same row through report_indicators - that is what links them.
 */
@Entity('indicators')
@Unique('UQ_indicators_type_value', ['type', 'normalizedValue'])
export class Indicator extends BaseEntity {
  @Column({ type: 'enum', enum: IndicatorType, enumName: 'indicator_type_enum' })
  type!: IndicatorType;

  @Index('IDX_indicators_normalized_value')
  @Column({ length: 255 })
  normalizedValue!: string;

  @Column({ length: 255 })
  maskedValue!: string;

  @ManyToMany('Report', 'indicators')
  reports?: Relation<Report[]>;
}
