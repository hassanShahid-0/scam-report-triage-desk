import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { PaginatedResult } from '../dto/paginated-result';

/** Wraps list results in `{ data, meta }`; every other response passes through unchanged. */
@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((value) => {
        if (value instanceof PaginatedResult) {
          return {
            data: value.items,
            meta: {
              page: value.page,
              limit: value.limit,
              total: value.total,
              totalPages: Math.max(1, Math.ceil(value.total / value.limit)),
            },
          };
        }
        return value;
      }),
    );
  }
}
