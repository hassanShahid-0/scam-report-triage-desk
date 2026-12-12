/**
 * Returned by services for list endpoints. TransformInterceptor turns it into
 * the public `{ data, meta: { page, limit, total, totalPages } }` shape.
 */
export class PaginatedResult<T> {
  constructor(
    public readonly items: T[],
    public readonly total: number,
    public readonly page: number,
    public readonly limit: number,
  ) {}
}
