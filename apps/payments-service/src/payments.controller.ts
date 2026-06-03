// Payments microservice transport layer — request/response commands only.
import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, Ctx, RmqContext } from '@nestjs/microservices';
import { PAYMENTS_PATTERNS, CreateIntentCommand, WebhookCommand } from '@app/contracts';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  private ack(ctx: RmqContext): void {
    ctx.getChannelRef().ack(ctx.getMessage());
  }

  @MessagePattern(PAYMENTS_PATTERNS.CREATE_INTENT)
  async createIntent(@Payload() cmd: CreateIntentCommand, @Ctx() ctx: RmqContext) {
    try {
      return await this.paymentsService.createPaymentIntent(cmd);
    } finally {
      this.ack(ctx);
    }
  }

  @MessagePattern(PAYMENTS_PATTERNS.HANDLE_WEBHOOK)
  async handleWebhook(@Payload() cmd: WebhookCommand, @Ctx() ctx: RmqContext) {
    try {
      return await this.paymentsService.handleWebhook(cmd.payloadBase64, cmd.signature);
    } finally {
      this.ack(ctx);
    }
  }
}
