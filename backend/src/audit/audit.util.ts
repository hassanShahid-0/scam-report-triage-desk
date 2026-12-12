/**
 * Allow-list of fields that may appear in the audit `changes` JSON, per entity.
 * Anything else (password hashes, tokens, file contents, full indicator values)
 * is never written to the log.
 */
export const AUDIT_FIELDS: Record<string, string[]> = {
  Report: [
    'referenceNo',
    'title',
    'description',
    'scamTypeId',
    'incidentDate',
    'contactMethod',
    'amountLost',
    'status',
    'statusReason',
    'caseId',
    'flagged',
    'matchScore',
    'indicators',
    'officerNotesUpdated',
  ],
  Case: ['caseNumber', 'title', 'summary', 'severity', 'status', 'assignedOfficerId', 'reportId'],
  CaseAction: ['caseId', 'type', 'status', 'note', 'visibleToReporter', 'completedAt'],
  ScamType: ['name', 'description', 'riskLevel', 'isActive'],
  Evidence: ['reportId', 'originalName', 'mimeType', 'sizeBytes'],
  User: ['fullName', 'email', 'role', 'isActive', 'passwordChanged'],
};

const FORBIDDEN_KEY = /pass(word)?|token|secret|authorization|cookie|hash|jwt/i;

type Changes = Record<string, { old: unknown; new: unknown }>;

function normalise(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (value === undefined) return null;
  return value;
}

/** Recursively removes any key that looks like a secret. Exported for unit tests. */
export function redactSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => redactSecrets(v)) as T;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEY.test(key) && key !== 'passwordChanged') continue;
      out[key] = redactSecrets(v);
    }
    return out as T;
  }
  return value;
}

/** Field-level diff of allow-listed fields: { field: { old, new } }. */
export function diffChanges(
  entityType: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Changes {
  const allowed = AUDIT_FIELDS[entityType] ?? [];
  const changes: Changes = {};
  for (const field of allowed) {
    if (!(field in after)) continue;
    const oldValue = normalise(before[field]);
    const newValue = normalise(after[field]);
    if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
      changes[field] = { old: oldValue, new: newValue };
    }
  }
  return changes;
}

/** For CREATE entries: every allow-listed field as { old: null, new: value }. */
export function snapshotChanges(entityType: string, entity: Record<string, unknown>): Changes {
  const allowed = AUDIT_FIELDS[entityType] ?? [];
  const changes: Changes = {};
  for (const field of allowed) {
    if (field in entity && entity[field] !== undefined) {
      changes[field] = { old: null, new: normalise(entity[field]) };
    }
  }
  return changes;
}

/** Only keeps allow-listed fields and strips anything secret-looking. */
export function sanitizeChanges(
  entityType: string,
  changes: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!changes) return null;
  const allowed = AUDIT_FIELDS[entityType];
  const filtered: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(changes)) {
    if (allowed && !allowed.includes(key)) continue;
    if (FORBIDDEN_KEY.test(key) && key !== 'passwordChanged') continue;
    filtered[key] = redactSecrets(value);
  }
  return Object.keys(filtered).length ? filtered : null;
}
