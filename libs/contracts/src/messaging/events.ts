// ── Events (fire-and-forget) ──────────────────────────────────────────────────
// Used with ClientProxy.emit(event, payload). The producer does NOT wait for a
// response. The consuming service handles them with @EventPattern(event).

// Domain events emitted by the payments service and consumed by the orders
// service to keep an order's paymentStatus in sync with Stripe.
export const ORDER_EVENTS = {
  PAYMENT_SUCCEEDED: 'order.payment_succeeded',
  PAYMENT_FAILED: 'order.payment_failed',
} as const;

// Mail events — the whole point of "RabbitMQ for sending mail events".
// Producers (gateway/auth, gateway/chat, orders-service, payments-service)
// emit these to QUEUES.MAIL; the mailer-service consumes and sends the email.
// Email is therefore fully decoupled and asynchronous: producers never block on
// SMTP, and a slow/broken mail server can never fail a checkout or a login.
export const MAIL_EVENTS = {
  USER_REGISTERED: 'mail.user_registered',
  PASSWORD_RESET: 'mail.password_reset',
  PASSWORD_CHANGED: 'mail.password_changed',
  CHAT_NOTIFICATION: 'mail.chat_notification',
  ORDER_CONFIRMATION: 'mail.order_confirmation',
  ORDER_CANCELLED: 'mail.order_cancelled',
  ORDER_SHIPPED: 'mail.order_shipped',
  PAYMENT_FAILED: 'mail.payment_failed',
} as const;
