// Structured JSON logging via nestjs-pino. Every log line is enriched (via the
// pino `mixin`) with the active OpenTelemetry trace_id/span_id and the
// correlationId carried in baggage — so one id (the trace_id) appears on logs
// from the gateway, orders, payments AND mailer for the same request. Loki/
// promtail can then pivot from a trace to all its logs and back.
import { DynamicModule } from '@nestjs/common';
import { LoggerModule, Params } from 'nestjs-pino';
import { trace, context, propagation } from '@opentelemetry/api';
import { randomUUID } from 'crypto';

export const CORRELATION_ID_HEADER = 'x-request-id';
export const CORRELATION_BAGGAGE_KEY = 'correlation_id';

function traceContextMixin(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const span = trace.getSpan(context.active());
  if (span) {
    const sc = span.spanContext();
    out.trace_id = sc.traceId;
    out.span_id = sc.spanId;
  }
  const correlationId = propagation
    .getBaggage(context.active())
    ?.getEntry(CORRELATION_BAGGAGE_KEY)?.value;
  if (correlationId) out.correlation_id = correlationId;
  return out;
}

// Build the pino transport: always JSON to stdout; additionally ship to Loki when
// LOKI_URL is set (so logs land in Grafana even though the apps run outside Docker).
function buildTransport(serviceName: string) {
  const targets: any[] = [{ target: 'pino/file', options: { destination: 1 }, level: process.env.LOG_LEVEL ?? 'info' }];
  if (process.env.LOG_PRETTY === 'true') {
    targets[0] = { target: 'pino-pretty', options: { singleLine: true } };
  }
  if (process.env.LOKI_URL) {
    targets.push({
      target: 'pino-loki',
      level: process.env.LOG_LEVEL ?? 'info',
      options: {
        host: process.env.LOKI_URL,
        batching: true,
        interval: 5,
        labels: { service: serviceName, env: process.env.NODE_ENV ?? 'development' },
      },
    });
  }
  return { targets };
}

export function buildLoggerModule(serviceName: string): DynamicModule {
  const isProd = process.env.NODE_ENV === 'production';
  const params: Params = {
    pinoHttp: {
      name: serviceName,
      level: process.env.LOG_LEVEL ?? (isProd ? 'info' : 'debug'),
      transport: buildTransport(serviceName),
      autoLogging: true,
      redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body.password'],
      mixin: traceContextMixin,
      // Reuse an inbound x-request-id or mint one (the response header itself is
      // owned by the gateway's RequestIdMiddleware to avoid double-setting it).
      genReqId: (req: any) => {
        const existing = req.headers?.[CORRELATION_ID_HEADER];
        return (Array.isArray(existing) ? existing[0] : existing)?.trim() || randomUUID();
      },
      customProps: () => ({ service: serviceName }),
    },
  };
  return LoggerModule.forRoot(params);
}
