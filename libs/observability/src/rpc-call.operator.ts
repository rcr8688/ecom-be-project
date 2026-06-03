// Gateway-side RxJS operator applied to every ClientProxy.send() pipeline. It:
//   1. enforces a timeout so a slow/absent microservice returns fast (no hung
//      HTTP request) — an unanswered RMQ request would otherwise wait forever;
//   2. maps the serialized RPC error payload back to the correct HttpException so
//      the gateway's HttpExceptionFilter renders the right status code.
import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { Observable, throwError, TimeoutError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';
import { RpcErrorPayload } from './rpc-exception.filter';

const DEFAULT_TIMEOUT_MS = Number(process.env.RPC_TIMEOUT_MS ?? 10000);

export function rpcCall<T>(timeoutMs: number = DEFAULT_TIMEOUT_MS) {
  return (source: Observable<T>): Observable<T> =>
    source.pipe(
      timeout({ each: timeoutMs }),
      catchError((err) => {
        if (err instanceof TimeoutError) {
          return throwError(() => new ServiceUnavailableException('Upstream service did not respond in time'));
        }
        // A structured payload from AllExceptionsRpcFilter?
        const payload = err as Partial<RpcErrorPayload>;
        if (payload && typeof payload.statusCode === 'number') {
          return throwError(
            () =>
              new HttpException(
                { statusCode: payload.statusCode, message: payload.message, error: payload.error },
                payload.statusCode,
              ),
          );
        }
        // Transport/connection error (broker down, no consumer, etc.)
        return throwError(() => new ServiceUnavailableException('Upstream service unavailable'));
      }),
    );
}
