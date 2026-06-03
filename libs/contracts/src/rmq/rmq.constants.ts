// ── RabbitMQ topology ─────────────────────────────────────────────────────────
// With the NestJS RMQ transport, each microservice consumes from exactly ONE
// durable queue. A producer sends/emits to a target queue by configuring a
// ClientProxy with that queue name. These constants are the single source of
// truth for queue names (used by both the consumer's main.ts and every producer).

export const QUEUES = {
  ORDERS: 'orders_queue',
  PAYMENTS: 'payments_queue',
  MAIL: 'mail_queue',
} as const;

// DI tokens for the ClientProxy instances injected into producers.
export const CLIENTS = {
  ORDERS: 'ORDERS_CLIENT',
  PAYMENTS: 'PAYMENTS_CLIENT',
  MAIL: 'MAIL_CLIENT',
} as const;
