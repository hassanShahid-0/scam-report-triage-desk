/**
 * Converts "-createdAt" into ['createdAt', 'DESC'] after checking the field
 * against an allow-list (prevents sorting on arbitrary columns / SQL injection).
 */
export function parseSort(
  sort: string | undefined,
  allowed: Record<string, string>,
  fallback: [string, 'ASC' | 'DESC'],
): [string, 'ASC' | 'DESC'] {
  if (!sort) return fallback;
  const desc = sort.startsWith('-');
  const key = desc ? sort.slice(1) : sort;
  const column = allowed[key];
  if (!column) return fallback;
  return [column, desc ? 'DESC' : 'ASC'];
}
