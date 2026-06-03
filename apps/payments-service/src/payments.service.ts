// Stripe integration (ported from the monolith) + webhook processing.
// On a verified webhook it fans out two emits:
//   - a domain event to the orders-service (keep paymentStatus in sync)
//   - a mail event to the mailer-service (notify the customer on failure)
import { Injectable, Inject, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import Stripe from 'stripe';
import { CLIENTS, ORDER_EVENTS, MAIL_EVENTS, CreateIntentCommand } from '@app/contracts';

@Injectable()
export class PaymentsService {
  private readonly stripe: Stripe;
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private configService: ConfigService,
    @Inject(CLIENTS.ORDERS) private ordersClient: ClientProxy,
    @Inject(CLIENTS.MAIL) private mailClient: ClientProxy,
  ) {
    this.stripe = new Stripe(this.configService.get('stripe.secretKey') ?? '', {
      apiVersion: '2023-10-16',
    });
  }

  async createPaymentIntent(cmd: CreateIntentCommand) {
    const amount = cmd.amount;
    if (amount <= 0) throw new BadRequestException('Invalid amount');
    try {
      const intent = await this.stripe.paymentIntents.create({
        amount: Math.round(amount), // already in cents from frontend
        currency: cmd.currency ?? 'usd',
        automatic_payment_methods: { enabled: true },
        metadata: cmd.metadata ?? {},
      });
      return { clientSecret: intent.client_secret };
    } catch (err) {
      this.logger.error('Stripe createPaymentIntent failed', err as any);
      throw new BadRequestException('Payment processing error');
    }
  }

  // Verify the signature against the raw body, then act on the event.
  async handleWebhook(payloadBase64: string, signature: string) {
    const webhookSecret = this.configService.get<string>('stripe.webhookSecret');
    const payload = Buffer.from(payloadBase64, 'base64');

    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(payload, signature, webhookSecret!);
    } catch {
      throw new BadRequestException('Invalid webhook signature');
    }

    switch (event.type) {
      case 'payment_intent.succeeded': {
        const intent = event.data.object as Stripe.PaymentIntent;
        this.emit(this.ordersClient, ORDER_EVENTS.PAYMENT_SUCCEEDED, { paymentIntentId: intent.id });
        break;
      }
      case 'payment_intent.payment_failed': {
        const intent = event.data.object as Stripe.PaymentIntent;
        this.emit(this.ordersClient, ORDER_EVENTS.PAYMENT_FAILED, { paymentIntentId: intent.id });
        this.emit(this.mailClient, MAIL_EVENTS.PAYMENT_FAILED, {
          email: intent.receipt_email ?? (intent.metadata?.email as string),
          amount: intent.amount,
          orderNumber: intent.metadata?.orderNumber,
          reason: intent.last_payment_error?.message,
        });
        break;
      }
      default:
        this.logger.debug(`Unhandled Stripe event: ${event.type}`);
    }

    return { received: true };
  }

  private emit(client: ClientProxy, pattern: string, payload: Record<string, unknown>): void {
    client.emit(pattern, payload).subscribe({ error: () => {} });
  }
}
