// ── Commands (request/response) ───────────────────────────────────────────────
// Used with ClientProxy.send(pattern, payload) -> Observable<Response>.
// The consuming service handles them with @MessagePattern(pattern).
// The gateway uses these to delegate HTTP requests to the right microservice.

export const ORDERS_PATTERNS = {
  CHECKOUT: 'orders.checkout',
  FIND_MY: 'orders.find_my',
  FIND_ONE: 'orders.find_one',
  CANCEL: 'orders.cancel',
  DASHBOARD_STATS: 'orders.dashboard_stats',
} as const;

export const PAYMENTS_PATTERNS = {
  CREATE_INTENT: 'payments.create_intent',
  HANDLE_WEBHOOK: 'payments.handle_webhook',
} as const;
