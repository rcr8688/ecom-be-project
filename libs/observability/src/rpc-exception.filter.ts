// Microservice-side global filter. When a @MessagePattern handler throws, this
// turns the error into a SERIALIZABLE payload { statusCode, message, error } and
// streams it back to the caller. Without this, a thrown BadRequestException loses
// its 400 status by the time it reaches the gateway and surfaces as a generic 500.
import { Catch, ExceptionFilter, ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { Observable, throwError } from 'rxjs';

export interface RpcErrorPayload {
  statusCode: number;
  message: string | string[];
  error: string;
}

function toPayload(exception: unknown): RpcErrorPayload {
  if (exception instanceof HttpException) {
    const res = exception.getResponse();
    const status = exception.getStatus();
    return {
      statusCode: status,
      message: typeof res === 'string' ? res : (res as any).message ?? exception.message,
      error: (typeof res === 'object' && (res as any).error) || HttpStatus[status] || 'Error',
    };
  }
  if (exception instanceof RpcException) {
    const err = exception.getError();
    return typeof err === 'object'
      ? (err as RpcErrorPayload)
      : { statusCode: 500, message: String(err), error: 'RpcException' };
  }
  return {
    statusCode: 500,
    message: (exception as any)?.message ?? 'Internal microservice error',
    error: 'InternalServerError',
  };
}

// Context-aware global filter for the microservices. In RPC context it streams a
// serializable { statusCode, message, error } back to the gateway (preserving the
// status); in HTTP context (the /health endpoint) it writes a normal JSON response.
@Catch()
export class AllExceptionsRpcFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): Observable<never> | void {
    const payload = toPayload(exception);
    if (host.getType() === 'http') {
      const res = host.switchToHttp().getResponse();
      res.status(payload.statusCode).json({ ...payload, timestamp: new Date().toISOString() });
      return;
    }
    return throwError(() => payload);
  }
}
