// Gateway Payment controller — delegates to the payments-service over RabbitMQ.
// The Stripe webhook stays a single public ingress here: the gateway reads the
// raw body (needed for signature verification), base64-encodes it so it survives
// JSON transport, and forwards it to the payments-service to verify + process.
import { Controller, Post, Body, Headers, Req, RawBodyRequest, Inject, SetMetadata } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../../common/guards/jwt-auth.guard';
import { rpcCall } from '@app/observability';
import { CLIENTS, PAYMENTS_PATTERNS, CreateIntentCommand, WebhookCommand } from '@app/contracts';

const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

@Controller('payment')
export class PaymentController {
  constructor(@Inject(CLIENTS.PAYMENTS) private readonly paymentsClient: ClientProxy) {}

  @Post('intent')
  createPaymentIntent(@Body() body: { amount: number; currency?: string }) {
    const payload: CreateIntentCommand = { amount: body.amount, currency: body.currency };
    return this.paymentsClient.send(PAYMENTS_PATTERNS.CREATE_INTENT, payload).pipe(rpcCall());
  }

  // Stripe webhooks must be public (no JWT) and receive the raw body.
  @Public()
  @Post('webhook')
  handleWebhook(
    @Headers('stripe-signature') signature: string,
    @Req() req: RawBodyRequest<Request>,
  ) {
    const payload: WebhookCommand = {
      payloadBase64: (req.rawBody ?? Buffer.from('')).toString('base64'),
      signature,
    };
    return this.paymentsClient.send(PAYMENTS_PATTERNS.HANDLE_WEBHOOK, payload).pipe(rpcCall());
  }
}
