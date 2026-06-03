# Production-Grade Observability & Resilience

This document covers the debugging/observability layer added on top of the
microservices: **distributed tracing, structured logs, metrics, health checks,
RPC error propagation, timeouts, and dead-letter/retry queues**. Everything
shared lives in `libs/observability` (`@app/observability`) and is wired into all
four services.

---

## 1. The problem it solves

In a monolith a stack trace tells you everything. Across a gateway + 3 RabbitMQ
consumers it doesn't: a failed checkout could be the orders-service, the broker,
or Mongo, and the logs are in three different processes. This layer makes a single
request traceable end-to-end and makes failures visible with the right status code
instead of a generic 500 or a silent drop.

---

## 2. Distributed tracing (OpenTelemetry → Tempo)

- Each service starts the OTel SDK **before anything else** via `src/otel.ts`
  (imported as the first line of `main.ts`), so the auto-instrumentations patch
  `http`, `express`, `amqplib` and `mongodb` at require time.
- `getNodeAutoInstrumentations()` creates spans automatically; the **amqplib**
  instrumentation injects/extracts W3C `tracepart` + baggage into RabbitMQ message
  headers, so **one trace spans the gateway → orders → mailer hop** with no manual
  context passing.
- Spans export via OTLP/HTTP to the **OpenTelemetry Collector** (`:4318`) →
  **Tempo** → viewable in Grafana.

## 3. Structured logs (pino → Loki), correlated to traces

- `buildLoggerModule(serviceName)` configures **nestjs-pino**: JSON to stdout,
  secrets redacted, request logging via pino-http.
- A pino `mixin` stamps every line with the active **`trace_id` / `span_id`** (and
  `correlation_id` baggage if present). **`trace_id` is the correlation key** — grep
  it to see one request's logs across all four services.
- When `LOKI_URL` is set, a `pino-loki` transport ships logs to **Loki**; Grafana's
  Loki datasource has a derived field that turns `trace_id` into a link to the
  Tempo trace (and Tempo links back to logs). The gateway's `x-request-id`
  response header remains the client-facing handle.

## 4. Metrics (OpenTelemetry → Prometheus)

- HTTP/runtime metrics come from the auto-instrumentations.
- Domain metrics in `libs/observability/src/metrics.ts` (`MessageMetrics`) count
  message outcomes per queue/pattern: `messaging_consumed_total`,
  `messaging_failed_total`, `messaging_retried_total`,
  `messaging_dead_lettered_total`. Emitted from `consumeWithRetry`.
- Exported via OTLP → Collector (`:8889`) → scraped by **Prometheus** → Grafana.

## 5. Health checks (Terminus)

Each service exposes (pure RMQ services open a small management HTTP port for it):

| Service | Health URL |
|---|---|
| gateway | `http://localhost:3000/api/health` |
| orders-service | `http://localhost:3011/health` |
| payments-service | `http://localhost:3012/health` |
| mailer-service | `http://localhost:3013/health` |

`GET /health` pings RabbitMQ (all) and MongoDB (gateway + orders); `GET /health/live`
is a bare liveness probe. Wire these to your orchestrator's readiness/liveness.

## 6. RPC error propagation + timeouts

- **Microservice side** — `AllExceptionsRpcFilter` (global) turns a thrown
  `BadRequestException`/`NotFoundException`/etc. into a serializable
  `{ statusCode, message, error }` sent back to the caller. (In HTTP context, e.g.
  the `/health` route, it writes a normal JSON response.)
- **Gateway side** — every `ClientProxy.send()` is piped through `rpcCall()`, which
  (a) applies a `RPC_TIMEOUT_MS` timeout → **503** if a service is down/slow
  (instead of a hung HTTP request), and (b) re-throws the payload as the matching
  `HttpException` so the original **400/404/409** reaches the client.

## 7. Dead-letter queues + retries

`assertRmqTopology()` (run at each consumer's startup) declares, per queue `Q`:

```
Q          main queue (dead-letters to Q.dlx on nack-without-requeue)
Q.dlx      fanout exchange for poison messages
Q.dlq      terminal queue — inspect/replay failures here
Q.retry    holds a message for a per-message TTL, then routes back to Q
```

Event handlers run through `consumeWithRetry()`:
- success → `ack` (+ `messaging_consumed_total`);
- failure → republish to `Q.retry` with an incremented `x-attempt` and exponential
  `expiration` (2s, 4s, 8s…), then `ack` the original (+ `messaging_retried_total`);
- after `maxAttempts` → `nack(requeue=false)` → `Q.dlx` → `Q.dlq`
  (+ `messaging_dead_lettered_total`).

So a permanently-broken email (bad template, dead SMTP) is retried a few times and
then parked in `mail_queue.dlq` for inspection — never lost, never looping.

---

## 8. Running the stack

```bash
npm run infra:up        # RabbitMQ, Mongo, OTel Collector, Tempo, Prometheus, Loki, Grafana
npm run build
npm run start:dev:gateway   # + :orders :payments :mailer (each in its own terminal)
```

| UI | URL |
|---|---|
| Grafana (traces + logs + metrics) | http://localhost:3001 (anonymous admin) |
| Prometheus | http://localhost:9090 |
| Tempo API | http://localhost:3200 |
| RabbitMQ management | http://localhost:15672 (guest/guest) |

**Try it:** hit an authenticated endpoint, then in Grafana → Explore pick **Tempo**,
open the trace, and use *Logs for this span* to jump to the correlated Loki logs.

### Relevant env (see `.env.development`)
`OTEL_EXPORTER_OTLP_ENDPOINT` (default `http://localhost:4318`), `LOKI_URL`,
`LOG_LEVEL`, `LOG_PRETTY` (set `true` locally for human-readable logs),
`RPC_TIMEOUT_MS`, `ORDERS_HEALTH_PORT` / `PAYMENTS_HEALTH_PORT` / `MAILER_HEALTH_PORT`.

---

## 9. Notes & trade-offs

- **Build is webpack** (not plain tsc). Webpack resolves the `@app/*` aliases at
  build time (a tsc build leaves bare `require("@app/..")` that Node can't resolve
  at runtime), emits a single flat `dist/apps/<app>/main.js`, keeps `node_modules`
  external (native modules + OTel instrumentation need the real modules), and copies
  the mailer's `.hbs` assets next to the bundle. Config: `webpack.config.js`.
- **OTel versions are pinned** (`sdk-node` and friends to the `1.25.x`/`0.52.x` line)
  with an `overrides` block, because a floating `^` pulled a second `sdk-metrics`
  copy whose `MetricReader` type was incompatible with `sdk-node`'s.
- **Logs ship straight to Loki via pino-loki** rather than through the Collector,
  because the apps run outside Docker (via `npm`); this is the reliable path. In a
  fully containerized deploy you could instead scrape stdout with promtail/alloy or
  add an OTLP logs exporter to the SDK.
- **Backoff is fixed-exponential per queue.** For per-message jitter or a tiered
  retry-queue ladder, extend `consumeWithRetry`/`assertRmqTopology`.
