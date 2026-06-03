import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';

export const REQUEST_ID_HEADER = 'x-request-id';

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string;
  }
}

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.headers[REQUEST_ID_HEADER];
    const id =
      (Array.isArray(incoming) ? incoming[0] : incoming)?.trim() || randomUUID();
    req.requestId = id;
    req.headers[REQUEST_ID_HEADER] = id; // so pino's genReqId reuses the same id
    res.setHeader('X-Request-Id', id);
    next();
  }
}