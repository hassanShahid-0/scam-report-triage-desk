import { InitialSchema1797057078497 } from './1797057078497-InitialSchema';
import { AuditAppendOnly1797057100000 } from './1797057100000-AuditAppendOnly';

/** Explicit, ordered migration list (works on every OS without glob patterns). */
export const MIGRATIONS = [InitialSchema1797057078497, AuditAppendOnly1797057100000];
