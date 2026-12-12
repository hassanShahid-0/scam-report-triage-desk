import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

const REASON: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Payload Too Large',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
};

/**
 * Global exception filter: every error leaves the API in one consistent shape
 * { statusCode, error, message, path, timestamp }. Database errors are mapped to
 * meaningful HTTP codes and internal details are never leaked to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'string') {
        message = response;
      } else if (response && typeof response === 'object') {
        const m = (response as { message?: string | string[] }).message;
        message = m ?? exception.message;
      }
      // Upload size limit from Multer: the API contract uses 400 for bad type or size.
      if (status === HttpStatus.PAYLOAD_TOO_LARGE) {
        status = HttpStatus.BAD_REQUEST;
        message = 'File is too large';
      }
    } else if (exception instanceof QueryFailedError) {
      const code = (exception as QueryFailedError & { code?: string }).code;
      switch (code) {
        case '23505':
          status = HttpStatus.CONFLICT;
          message = 'A record with the same unique value already exists';
          break;
        case '23503':
          status = HttpStatus.CONFLICT;
          message = 'The record is referenced by other data or a referenced record does not exist';
          break;
        case '23514':
          status = HttpStatus.BAD_REQUEST;
          message = 'A value violates a data constraint';
          break;
        case '22P02':
          status = HttpStatus.BAD_REQUEST;
          message = 'Invalid identifier or value format';
          break;
        default:
          this.logger.error(`Database error ${code ?? ''}: ${exception.message}`);
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    }

    const body: ErrorBody = {
      statusCode: status,
      error: REASON[status] ?? 'Error',
      message,
      path: req.originalUrl ?? req.url,
      timestamp: new Date().toISOString(),
    };
    res.status(status).json(body);
  }
}
