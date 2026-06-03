// Typed payloads exchanged over RabbitMQ. Both the producer (gateway/services)
// and the consumer (target service) import these so the wire contract is shared
// and a change on one side breaks compilation on the other.

// ── Identity passed from the gateway to services ─────────────────────────────
// Services trust the gateway to have authenticated the JWT; the gateway forwards
// the minimal verified principal instead of the raw token.
export interface AuthUser {
  sub: string;        // user id
  email: string;
  role: string;
  firstName?: string;
  lastName?: string;
}

// ── Orders commands ──────────────────────────────────────────────────────────
export interface ShippingAddressDto {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country?: string;
}

export interface CheckoutCommand {
  user: AuthUser;
  shippingAddress: ShippingAddressDto;
  paymentMethod: 'card' | 'paypal' | 'bank_transfer' | 'cod';
  paymentIntentId?: string;
  couponCode?: string;
  notes?: string;
}

export interface FindMyOrdersCommand {
  userId: string;
  page?: number;
  limit?: number;
}

export interface FindOneOrderCommand {
  orderId: string;
  userId: string;
  role: string;
}

export interface CancelOrderCommand {
  orderId: string;
  userId: string;
}

// ── Payments commands ────────────────────────────────────────────────────────
export interface CreateIntentCommand {
  amount: number;          // in cents
  currency?: string;
  metadata?: Record<string, string>;
}

export interface WebhookCommand {
  // raw body forwarded from the gateway, base64-encoded so it survives JSON transport
  payloadBase64: string;
  signature: string;
}

// ── Cross-service domain events ──────────────────────────────────────────────
export interface OrderPaymentStatusEvent {
  paymentIntentId: string;
  orderId?: string;
}

// ── Mail event payloads ──────────────────────────────────────────────────────
// Each carries everything the mailer needs to render its template — the mailer
// owns no business data, so producers must include the recipient + context.
export interface MailRecipient {
  email: string;
  firstName?: string;
}

export interface UserRegisteredMail extends MailRecipient {
  verifyToken: string;
}
export interface PasswordResetMail extends MailRecipient {
  resetToken: string;
}
export interface PasswordChangedMail extends MailRecipient {}
export interface ChatNotificationMail extends MailRecipient {
  senderName: string;
  message: string;
}
export interface OrderMail extends MailRecipient {
  orderId: string;
  orderNumber: string;
  total: number;
  items?: any[];
  shippingAddress?: ShippingAddressDto;
  tracking?: { carrier?: string; number?: string; url?: string };
}
export interface PaymentFailedMail extends MailRecipient {
  orderNumber?: string;
  amount: number;
  reason?: string;
}
