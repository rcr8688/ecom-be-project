// TOPIC: NestJS Interceptor — structured request/response logging for prod
import { Injectable, NestInterceptor, ExecutionContext, CallHandler, Logger } from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const { method, url, ip, requestId } = req;
    const userId = req.user?.sub ?? 'anonymous';
    const start = Date.now();

    return next.handle().pipe(
      tap(() => {
        const res = context.switchToHttp().getResponse();
        this.logger.log(`${method} ${url} ${res.statusCode} ${Date.now() - start}ms user=${userId} ip=${ip} req=${requestId}`);
      }),
      catchError(err => {
        this.logger.error(`${method} ${url} ${err.status ?? 500} ${Date.now() - start}ms user=${userId} req=${requestId} — ${err.message}`);
        return throwError(() => err);
      })
    );
  }
}
