import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, Relation } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { CaseSeverity, CaseStatus } from '../../common/enums';
import type { User } from '../../users/user.entity';
import type { Report } from '../../reports/entities/report.entity';
import type { CaseAction } from '../../actions/action.entity';

@Entity('cases')
export class Case extends BaseEntity {
  @Index('UQ_cases_case_number', { unique: true })
  @Column({ length: 20 })
  caseNumber!: string;

  @Column({ length: 150 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  summary!: string | null;

  @Index('IDX_cases_severity')
  @Column({
    type: 'enum',
    enum: CaseSeverity,
    enumName: 'case_severity_enum',
    default: CaseSeverity.MEDIUM,
  })
  severity!: CaseSeverity;

  @Index('IDX_cases_status')
  @Column({
    type: 'enum',
    enum: CaseStatus,
    enumName: 'case_status_enum',
    default: CaseStatus.OPEN,
  })
  status!: CaseStatus;

  @Column({ type: 'uuid' })
  assignedOfficerId!: string;

  @ManyToOne('User', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'assignedOfficerId' })
  assignedOfficer?: Relation<User>;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne('User', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdById' })
  createdBy?: Relation<User>;

  @OneToMany('Report', 'case')
  reports?: Relation<Report[]>;

  @OneToMany('CaseAction', 'case')
  actions?: Relation<CaseAction[]>;
}
