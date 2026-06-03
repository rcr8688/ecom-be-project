// Thin gateway module: HTTP controller only. Stripe logic lives in the
// payments-service, reached via the global MessagingModule (PAYMENTS_CLIENT).
import { Module } from '@nestjs/common';
import { PaymentController } from './payment.controller';

@Module({
  controllers: [PaymentController],
})
export class PaymentModule {}
