import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

/**
 * Logs method, path, status code and duration only. Headers, query strings and
 * bodies are never logged, so tokens and passwords cannot leak into logs.
 */
@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    const start = process.hrtime.bigint();
    const path = (req.originalUrl ?? req.url).split('?')[0];
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      if (process.env.NODE_ENV !== 'test') {
        this.logger.log(`${req.method} ${path} ${res.statusCode} ${ms.toFixed(1)}ms`);
      }
    });
    next();
  }
}
