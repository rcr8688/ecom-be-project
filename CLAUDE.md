# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

NestJS 10 **monorepo** (`nest-cli.json` `monorepo: true`) of four apps that communicate over **RabbitMQ**:
`gateway` (HTTP ingress), `orders-service`, `payments-service`, `mailer-service`; plus three libs
(`@app/contracts`, `@app/schemas`, `@app/observability`). Deep dives: [`MICROSERVICES.md`](./MICROSERVICES.md)
(message flows) and [`OBSERVABILITY.md`](./OBSERVABILITY.md) (tracing/logging/metrics/resilience).

- `npm run infra:up` / `infra:down` — start/stop all infra via `docker-compose`: RabbitMQ (UI :15672, guest/guest), Mongo, and the observability stack (OTel Collector, Tempo, Prometheus, Loki, Grafana on :3001).
- `npm run start:dev:<svc>` — watch mode for one app (`gateway`/`orders`/`payments`/`mailer`); each runs in its own process. `npm run start:dev` aliases the gateway.
- `npm run build` — builds all four apps (webpack). Per-app: `npm run build:<svc>`.
- `npm run start:prod:<svc>` — runs the compiled entry `dist/apps/<svc>/main.js`.
- `npm run lint` — ESLint over `{src,apps,libs,test}/**/*.ts`. No ESLint config is checked in, so this relies on defaults.
- **No test runner is configured** — no `test` script, no `jest`/`@nestjs/testing`. Do not assume tests can be run.

Env files are selected by `NODE_ENV`: each app loads `.env.${NODE_ENV ?? 'development'}` then `.env`. All services share one config factory — `libs/contracts/src/configuration.ts` (Mongo URI, RabbitMQ URL, JWT secrets, SMTP, Stripe secret/webhook secret, Redis, frontend URL, OTel/Loki endpoints, per-service health ports).

## Build system (non-obvious — read before changing build config)

- **Builds use webpack, not plain tsc** (`webpack: true` + `webpackConfigPath: webpack.config.js` per app in `nest-cli.json`). Webpack is required to (1) resolve the `@app/*` path aliases at build time — a tsc build leaves bare `require("@app/..")` that **fails at runtime** — and (2) emit a single flat `dist/apps/<app>/main.js`. `webpack.config.js` aliases `@app/*` to the lib sources and externalizes everything in `node_modules` (native modules + OTel auto-instrumentation need the real, un-bundled modules). Needs the `ts-loader` devDep.
- **OpenTelemetry versions are pinned** (the `@opentelemetry/*` `1.25.x`/`0.52.x` line) with a top-level `overrides` block. A floating `^` pulls a second `sdk-metrics` copy whose `MetricReader` type is incompatible with `sdk-node`'s and breaks the build. Keep them pinned/deduped.
- Each app's `tsconfig.app.json` includes `../../libs/**/*` so ts-loader type-checks the libs.

## Architecture

`apps/gateway` is the only HTTP server. Its Orders/Payment/Analytics controllers contain **no business logic** — they `ClientProxy.send()` to the microservices over RabbitMQ (clients registered globally in `apps/gateway/src/messaging/messaging.module.ts`). The orders/payments/mailer services are RMQ consumers that also open a tiny HTTP port for health only. Data: one shared MongoDB (only the orders-service reads/writes orders; the gateway reaches orders purely via RMQ).

### Messaging contracts (`@app/contracts`)

Single source of truth for the wire protocol — always add/change message shapes here, never inline:
- `rmq.constants.ts` — queue names (`orders_queue`, `payments_queue`, `mail_queue`) and client DI tokens.
- `patterns.ts` — **commands** (request/response): `client.send(pattern, payload)` ↔ `@MessagePattern(pattern)`.
- `events.ts` — **events** (fire-and-forget): `client.emit(event, payload)` ↔ `@EventPattern(event)`. `MAIL_EVENTS.*` drive all email; `ORDER_EVENTS.*` are payments→orders status syncs.
- `payloads.ts` — typed payloads shared by producer and consumer.
- `rmq.options.ts` / `configuration.ts` — transport option builders + shared config factory.

> `emit()` returns a **cold** Observable — you must `.subscribe()` (producers here do, swallowing errors) or nothing is published.

### Email is event-driven

`EmailService` + the `.hbs` templates live **only** in `mailer-service`. Everything else "sends mail" by emitting a `mail.*` event to `mail_queue`: the gateway's `AuthService`/`ChatService` (welcome, reset, chat) and the orders/payments services (confirmation, cancellation, payment-failed). SMTP failures therefore can never fail a checkout, login, or payment.

### Auth model (gateway only)

- **All gateway routes are authenticated by default.** `apps/gateway/src/app.module.ts` registers three global guards via `APP_GUARD` in order: `JwtAuthGuard`, `ThrottlerGuard`, `RolesGuard`. Expose a public endpoint with `@SetMetadata(IS_PUBLIC_KEY, true)` (aliased locally as `Public()` — see `auth.controller.ts` / `payment.controller.ts`; no shared decorator file).
- `@Roles(...)` (`apps/gateway/src/common/decorators/roles.decorator.ts`) + `RolesGuard` read `request.user.role` from the JWT strategy.
- Rate limits: global 100/min; sensitive routes override with `@Throttle(...)` (register 5/min, login 10/min, forgot-password 3/min).
- **Microservices do not run the auth guards.** They trust the gateway, which forwards a minimal verified `AuthUser` (`sub`/`email`/`role`) inside command payloads.
- WebSocket auth is separate: `ChatGateway.handleConnection` validates `client.handshake.auth.token` via `ChatService.validateSocketToken`; message handlers use `@UseGuards(WsAuthGuard)`, errors caught by `WsExceptionFilter`.

### Cross-service error & resilience model (`@app/observability`)

This is what makes failures debuggable across processes — understand it before touching handlers:
- **RPC errors keep their status.** Microservices register `AllExceptionsRpcFilter` globally: a thrown `BadRequestException`/etc. is serialized to `{ statusCode, message, error }` and streamed back. The gateway pipes every `send()` through `rpcCall()`, which applies an `RPC_TIMEOUT_MS` timeout (→ 503 when a service is down/slow) and re-throws as the matching `HttpException` so the original 4xx reaches the client.
- **Manual acks + DLX/retry.** Consumers use `noAck:false`. Commands ack in `finally`. Event handlers run through `consumeWithRetry()`: success→ack; failure→republish to `<queue>.retry` with exponential backoff and an incremented `x-attempt`; after `maxAttempts`→`nack` to `<queue>.dlx`→`<queue>.dlq`. `assertRmqTopology()` declares this topology at each consumer's startup.
- **Tracing/logging:** each app imports `./otel` as the **first line of `main.ts`** (must precede all instrumented modules). Logs are pino JSON via `buildLoggerModule()`, stamped with the active `trace_id` (the cross-service correlation key) and shipped to Loki when `LOKI_URL` is set.

### Response shape (gateway)

Every gateway HTTP response is wrapped by `TransformInterceptor` into `{ data, message, statusCode, timestamp }`; errors are reshaped by `HttpExceptionFilter` into `{ statusCode, message, error, timestamp, path, requestId }`. Don't manually wrap responses. (Request logging is handled by pino-http, not a custom interceptor.)

### Stripe webhook — raw body across the RMQ hop

The gateway is created with `{ rawBody: true }` (and Helmet's `crossOriginEmbedderPolicy` disabled) so `PaymentController.handleWebhook` (marked `@Public()`, since Stripe sends no JWT) can read `req.rawBody`. It **base64-encodes the raw body** and forwards it to the payments-service over RMQ; the payments-service does the actual `stripe.webhooks.constructEvent` signature verification (base64 preserves the exact signed bytes) and then emits `order.payment_*` and `mail.payment_failed` events. Don't change the encoding or remove `rawBody` without understanding this chain.

### Shared schemas (`@app/schemas`) — intentional duplication

`@app/schemas` holds the Order/Cart/Product Mongoose schemas used by the orders-service. The gateway keeps its **own** Cart/Product schema copies for its cart/products modules. Same collection names → same data; each service modelling its own view is the deliberate microservice trade-off, not a bug.

### TypeScript config caveat

Root `tsconfig.json` has `strictNullChecks: false` and `noImplicitAny: false`. The codebase is not strict-null-safe; don't enable them as part of unrelated changes.
