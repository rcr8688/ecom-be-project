# Microservices Architecture — Orders, Payments & Event-Driven Mail

This backend was refactored from a single NestJS monolith into a **NestJS monorepo**
containing one HTTP gateway and three message-driven microservices, all communicating
over **RabbitMQ**. Email is now fully **event-driven**: no service talks to SMTP except
the dedicated mailer.

---

## 1. Topology

```
                         HTTP (REST, :3000)
                               │
                     ┌─────────▼──────────┐
                     │      gateway        │  apps/gateway
                     │  auth, products,    │  - authenticates JWT (global guard)
                     │  cart, chat, users  │  - owns no order/payment logic
                     └───┬─────┬───────┬───┘
        send()           │     │       │   emit()  (mail events from auth & chat)
   (request/response)    │     │       │
            ┌────────────▼─┐ ┌─▼──────────┐ │
            │ orders_queue │ │payments_que│ │
            └──────┬───────┘ └─────┬──────┘ │
                   │               │        │
        ┌──────────▼─────┐  ┌──────▼───────────┐    ┌──────────────▼────┐
        │ orders-service │  │ payments-service │    │   mail_queue       │
        │ Mongo (orders) │  │ Stripe (no DB)   │    └─────────┬──────────┘
        └──────┬─────────┘  └──────┬───────────┘              │
               │ emit(mail.*)      │ emit(mail.*)             │  emit(order.payment_*)
               │                   │ emit(order.payment_*) ───┘ (to orders_queue)
               └───────────────────┴──────────► mail_queue ───►┌──────────────────┐
                                                                │  mailer-service  │
                                                                │  Nodemailer+HBS  │
                                                                │  → SMTP          │
                                                                └──────────────────┘
```

Every service consumes from exactly **one** durable RabbitMQ queue. Producers target a
queue by name through a `ClientProxy`. Queue names and client tokens are defined once in
`libs/contracts/src/rmq/rmq.constants.ts`.

| Service            | Queue            | Role                                                            |
|--------------------|------------------|-----------------------------------------------------------------|
| `gateway`          | — (HTTP only)    | REST ingress; producer to all three queues                      |
| `orders-service`   | `orders_queue`   | Order domain logic + dashboard aggregation; producer to mail    |
| `payments-service` | `payments_queue` | Stripe intents + webhook verification; producer to orders & mail|
| `mailer-service`   | `mail_queue`     | The only SMTP client; renders Handlebars templates              |

---

## 2. Monorepo layout

```
apps/
  gateway/             HTTP API (the former monolith, minus orders/payments/email logic)
  orders-service/      RabbitMQ consumer  (@MessagePattern + @EventPattern)
  payments-service/    RabbitMQ consumer  (@MessagePattern)
  mailer-service/      RabbitMQ consumer  (@EventPattern) + .hbs templates
libs/
  contracts/           @app/contracts — queue names, patterns, events, payload DTOs, config
  schemas/             @app/schemas   — Order/Cart/Product Mongoose schemas (shared Mongo)
docker-compose.yml     RabbitMQ (+ management UI) and MongoDB
nest-cli.json          monorepo project definitions
```

Path aliases (`tsconfig.json`): `@app/contracts` → `libs/contracts/src`, `@app/schemas` →
`libs/schemas/src`.

---

## 3. Two communication styles

NestJS exposes both over the same RMQ transport:

- **Commands — request/response** (`client.send(pattern, payload)` ↔ `@MessagePattern`).
  The caller gets an `Observable` of the reply. The gateway uses this to delegate HTTP
  requests and stream the result straight back through `TransformInterceptor`.
  Patterns live in `libs/contracts/src/messaging/patterns.ts`.

- **Events — fire-and-forget** (`client.emit(event, payload)` ↔ `@EventPattern`).
  The producer does not wait for a result. This is how **all mail** and the
  payment→order status sync work. Event names live in
  `libs/contracts/src/messaging/events.ts`.

> Note: with NestJS' RMQ transport, `emit()` returns a *cold* Observable — you must
> `.subscribe()` (or `await firstValueFrom`) for the publish to actually happen. Every
> producer here subscribes with an error-swallowing handler so a broker hiccup never
> breaks the originating request.

---

## 4. Key flows

### 4.1 Checkout (command + event)

```
POST /api/orders/checkout
  → gateway OrdersController (JWT verified) builds CheckoutCommand { user, address, ... }
  → ordersClient.send(orders.checkout, cmd)                       [orders_queue]
      → orders-service: validate stock, create Order, deduct stock, clear cart
      → emit(mail.order_confirmation, { email, orderNumber, items, total })  [mail_queue]
      → returns the populated order  ──────────────────────────────► back to gateway → HTTP 201
  → mailer-service @EventPattern(mail.order_confirmation) → renders + sends email
```

The HTTP response returns as soon as the order is persisted; the confirmation email is
sent asynchronously and independently.

### 4.2 Stripe webhook (single public ingress, raw body preserved)

```
POST /api/payment/webhook  (Stripe, no JWT — @Public)
  → gateway reads req.rawBody (NestFactory created with { rawBody: true }),
    base64-encodes it, forwards WebhookCommand { payloadBase64, signature }
  → paymentsClient.send(payments.handle_webhook, cmd)             [payments_queue]
      → payments-service: stripe.webhooks.constructEvent(buffer, sig, secret)  ← verifies
      → on payment_intent.succeeded:  emit(order.payment_succeeded)  [orders_queue]
      → on payment_intent.payment_failed:
            emit(order.payment_failed) [orders_queue]
            emit(mail.payment_failed)  [mail_queue]
  → orders-service @EventPattern(order.payment_*) → updates Order.paymentStatus
  → mailer-service @EventPattern(mail.payment_failed) → emails the customer
```

Base64 matters: the raw bytes Stripe signed must reach the verifier **unmodified**;
JSON transport would otherwise corrupt the body and break signature verification.

### 4.3 Mail events from the gateway (auth & chat)

Because `EmailService` moved out of the gateway, `AuthService` and `ChatService` now
*emit* instead of calling it directly:

| Trigger                         | Event                    | Template            |
|---------------------------------|--------------------------|---------------------|
| register                        | `mail.user_registered`   | `welcome`           |
| forgot-password                 | `mail.password_reset`    | `password-reset`    |
| reset-password                  | `mail.password_changed`  | `password-changed`  |
| offline chat message            | `mail.chat_notification` | `chat-notification` |
| checkout (orders-service)       | `mail.order_confirmation`| `order-confirmation`|
| cancel (orders-service)         | `mail.order_cancelled`   | `order-cancelled`   |
| ship (orders-service, future)   | `mail.order_shipped`     | `order-shipped`     |
| payment failed (payments-svc)   | `mail.payment_failed`    | `payment-failed`    |

---

## 5. Reliability

- **Durable queues + persistent messages** (`queueOptions.durable`, `persistent`): survive
  a broker restart.
- **Manual acknowledgements** (`noAck: false`, `prefetchCount: 1`): a consumer acks only
  after the handler finishes. A crash mid-handler re-queues the message.
  - *Commands*: acked in a `finally`; any error rides back to the caller in the reply.
  - *Events*: acked on success, **nacked without requeue** on failure so a poison message
    drains to a dead-letter exchange instead of looping forever. (Wire up a DLX in
    RabbitMQ to capture these; for transient SMTP errors, switch to requeue + backoff.)
- **Decoupling**: SMTP lives only in the mailer. A slow or down mail server can never fail
  a checkout, a login, or a payment.

---

## 6. Running it

```bash
# 1. Start infrastructure (RabbitMQ + Mongo)
npm run infra:up                # docker-compose up -d ; UI at http://localhost:15672 (guest/guest)

# 2. Build everything (or build per app)
npm run build                   # gateway + orders + payments + mailer

# 3. Run each service in its own terminal (watch mode)
npm run start:dev:gateway       # HTTP on :3000
npm run start:dev:orders
npm run start:dev:payments
npm run start:dev:mailer

# Production (after npm run build)
npm run start:prod:gateway      # etc.
```

All services read the same `.env.${NODE_ENV}` file. New key: `RABBITMQ_URL`
(default `amqp://guest:guest@localhost:5672`). Mongo is shared via `MONGODB_URI`.

---

## 7. Design notes & trade-offs

- **Shared MongoDB.** All services point at one Mongo instance (per the chosen design).
  Only the orders-service reads/writes order data; the gateway reaches orders purely over
  RabbitMQ. To move to database-per-service later, give orders-service its own
  `MONGODB_URI` — no code change beyond config.
- **Duplicated schemas.** `libs/schemas` holds the canonical Order/Cart/Product schemas
  used by the orders-service. The gateway keeps its own Cart/Product copies for its cart
  and products modules. Each service modelling its own view of shared collections is the
  normal microservice trade-off; the collection names match, so they read the same data.
- **Single public ingress for Stripe.** The webhook stays on the gateway and is forwarded
  to payments over RMQ, so there's still just one externally-exposed endpoint. An
  alternative is to expose the webhook directly on a hybrid payments-service (HTTP+RMQ).
- **Fan-out.** Mail events go to one consumer (the mailer), so a direct queue is enough.
  If multiple independent consumers ever need the same event, switch the producers to a
  RabbitMQ **topic/fanout exchange** instead of a named queue.
```
