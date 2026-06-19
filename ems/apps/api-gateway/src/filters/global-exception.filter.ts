import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

/**
 * Converts all thrown exceptions into a consistent JSON shape:
 * {
 *   statusCode: number,
 *   error:      string,   // short machine-readable key
 *   message:    string,   // human-readable detail
 *   timestamp:  string,
 *   path:       string,
 * }
 *
 * The React frontend's axios interceptor reads `error` to decide
 * whether to redirect to login (401), show a permission banner (403),
 * or surface a toast (4xx / 5xx).
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx  = host.switchToHttp();
    const res  = ctx.getResponse<Response>();
    const req  = ctx.getRequest();

    let status  = HttpStatus.INTERNAL_SERVER_ERROR;
    let error   = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred';

    if (exception instanceof HttpException) {
      status  = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        message = (body as any).message ?? message;
        error   = (body as any).error ?? HttpStatus[status];
      }
      error = HttpStatus[status] ?? error;
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    }

    res.status(status).json({
      statusCode: status,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: req.url,
    });
  }
}
