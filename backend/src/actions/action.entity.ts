import { Column, Entity, Index, JoinColumn, ManyToOne, Relation } from 'typeorm';
import { BaseEntity } from '../common/base.entity';
import { ActionStatus, ActionType } from '../common/enums';
import type { Case } from '../cases/entities/case.entity';
import type { User } from '../users/user.entity';

/** A follow-up step recorded on a case (simulation only - no external system is contacted). */
@Entity('actions')
export class CaseAction extends BaseEntity {
  @Index('IDX_actions_case_id')
  @Column({ type: 'uuid' })
  caseId!: string;

  @ManyToOne('Case', 'actions', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'caseId' })
  case?: Relation<Case>;

  @Column({ type: 'enum', enum: ActionType, enumName: 'action_type_enum' })
  type!: ActionType;

  @Column({
    type: 'enum',
    enum: ActionStatus,
    enumName: 'action_status_enum',
    default: ActionStatus.PENDING,
  })
  status!: ActionStatus;

  @Column({ type: 'text' })
  note!: string;

  @Column({ default: false })
  visibleToReporter!: boolean;

  @Column({ type: 'uuid' })
  performedById!: string;

  @ManyToOne('User', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'performedById' })
  performedBy?: Relation<User>;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt!: Date | null;
}
