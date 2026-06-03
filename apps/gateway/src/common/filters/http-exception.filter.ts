// TOPIC: NestJS Exception Filter — uniform error shape across all endpoints
import {
  ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: HttpException, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    const message = typeof exceptionResponse === 'string'
      ? exceptionResponse
      : (exceptionResponse as any).message ?? exception.message;

    const body = {
      statusCode: status,
      message,
      error: HttpStatus[status] ?? 'Error',
      timestamp: new Date().toISOString(),
      path: request.url,
      requestId: request.requestId,
    };

    if (status >= 500) {
      this.logger.error(`${request.method} ${request.url} → ${status} req=${request.requestId}`, exception.stack);
    }

    response.status(status).json(body);
  }
}
