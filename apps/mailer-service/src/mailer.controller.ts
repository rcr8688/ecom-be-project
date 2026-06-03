// The mailer's event handlers. One @EventPattern per mail event. Each acks on
// success and nacks WITHOUT requeue on failure (so a permanently-failing message
// drains to a dead-letter exchange rather than looping). For transient SMTP
// failures you'd instead requeue with a retry/backoff + DLX policy.
import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload, Ctx, RmqContext } from '@nestjs/microservices';
import {
  MAIL_EVENTS, QUEUES,
  UserRegisteredMail, PasswordResetMail, PasswordChangedMail,
  ChatNotificationMail, OrderMail, PaymentFailedMail,
} from '@app/contracts';
import { consumeWithRetry } from '@app/observability';
import { EmailService } from './email.service';

@Controller()
export class MailerController {
  private readonly logger = new Logger(MailerController.name);

  constructor(private readonly email: EmailService) {}

  // Ack on success; on failure reschedule with exponential backoff via the retry
  // queue, then dead-letter after maxAttempts. Records consume/retry/DLQ metrics.
  private handle(ctx: RmqContext, work: () => Promise<void>): Promise<void> {
    return consumeWithRetry(ctx, work, {
      queue: QUEUES.MAIL,
      maxAttempts: 3,
      baseBackoffMs: 2000,
      logger: this.logger,
    });
  }

  @EventPattern(MAIL_EVENTS.USER_REGISTERED)
  userRegistered(@Payload() p: UserRegisteredMail, @Ctx() ctx: RmqContext) {
    return this.handle(ctx, () => this.email.sendWelcome(p));
  }

  @EventPattern(MAIL_EVENTS.PASSWORD_RESET)
  passwordReset(@Payload() p: PasswordResetMail, @Ctx() ctx: RmqContext) {
    return this.handle(ctx, () => this.email.sendPasswordReset(p));
  }

  @EventPattern(MAIL_EVENTS.PASSWORD_CHANGED)
  passwordChanged(@Payload() p: PasswordChangedMail, @Ctx() ctx: RmqContext) {
    return this.handle(ctx, () => this.email.sendPasswordChanged(p));
  }

  @EventPattern(MAIL_EVENTS.CHAT_NOTIFICATION)
  chatNotification(@Payload() p: ChatNotificationMail, @Ctx() ctx: RmqContext) {
    return this.handle(ctx, () => this.email.sendChatNotification(p));
  }

  @EventPattern(MAIL_EVENTS.ORDER_CONFIRMATION)
  orderConfirmation(@Payload() p: OrderMail, @Ctx() ctx: RmqContext) {
    return this.handle(ctx, () => this.email.sendOrderConfirmation(p));
  }

  @EventPattern(MAIL_EVENTS.ORDER_SHIPPED)
  orderShipped(@Payload() p: OrderMail, @Ctx() ctx: RmqContext) {
    return this.handle(ctx, () => this.email.sendOrderShipped(p));
  }

  @EventPattern(MAIL_EVENTS.ORDER_CANCELLED)
  orderCancelled(@Payload() p: OrderMail, @Ctx() ctx: RmqContext) {
    return this.handle(ctx, () => this.email.sendOrderCancelled(p));
  }

  @EventPattern(MAIL_EVENTS.PAYMENT_FAILED)
  paymentFailed(@Payload() p: PaymentFailedMail, @Ctx() ctx: RmqContext) {
    return this.handle(ctx, () => this.email.sendPaymentFailed(p));
  }
}
