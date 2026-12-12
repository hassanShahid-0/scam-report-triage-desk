import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../common/base.entity';
import { RiskLevel } from '../common/enums';

@Entity('scam_types')
export class ScamType extends BaseEntity {
  @Index('UQ_scam_types_name', { unique: true })
  @Column({ length: 80 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'enum', enum: RiskLevel, enumName: 'risk_level_enum', default: RiskLevel.MEDIUM })
  riskLevel!: RiskLevel;

  @Column({ default: true })
  isActive!: boolean;
}
