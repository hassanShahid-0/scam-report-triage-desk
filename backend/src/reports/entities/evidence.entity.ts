import { Column, Entity, Index, JoinColumn, ManyToOne, Relation } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import type { Report } from './report.entity';
import type { User } from '../../users/user.entity';

@Entity('evidence')
export class Evidence extends BaseEntity {
  @Index('IDX_evidence_report_id')
  @Column({ type: 'uuid' })
  reportId!: string;

  @ManyToOne('Report', 'evidence', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reportId' })
  report?: Relation<Report>;

  @Column({ type: 'uuid' })
  uploadedById!: string;

  @ManyToOne('User', { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploadedById' })
  uploadedBy?: Relation<User>;

  @Column({ length: 255 })
  originalName!: string;

  /** Randomised file name on disk (never the user-supplied name). */
  @Column({ length: 255 })
  storedName!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  url!: string | null;

  @Column({ length: 100 })
  mimeType!: string;

  @Column({ type: 'int' })
  sizeBytes!: number;
}
