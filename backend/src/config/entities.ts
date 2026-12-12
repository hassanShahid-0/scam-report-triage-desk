import { CaseAction } from '../actions/action.entity';
import { AuditLog } from '../audit/audit-log.entity';
import { Case } from '../cases/entities/case.entity';
import { Indicator } from '../indicators/indicator.entity';
import { Evidence } from '../reports/entities/evidence.entity';
import { Report } from '../reports/entities/report.entity';
import { ScamType } from '../scam-types/scam-type.entity';
import { User } from '../users/user.entity';

/** Explicit list (no glob) so the same config works on Windows, Linux, ts-node and dist. */
export const ENTITIES = [User, ScamType, Report, Indicator, Evidence, Case, CaseAction, AuditLog];
