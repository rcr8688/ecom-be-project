// Orders microservice transport layer. Maps RabbitMQ messages to service calls.
//  - @MessagePattern  → request/response commands from the gateway (send()).
//  - @EventPattern    → fire-and-forget domain events from the payments service.
// We use manual acks (noAck:false): a command is acked once handled (its error,
// if any, travels back to the caller in the reply); an event is acked on success
// and nacked WITHOUT requeue on failure so a poison message drains to a DLX
// instead of looping forever.
import { Controller, Logger } from '@nestjs/common';
import { MessagePattern, EventPattern, Payload, Ctx, RmqContext } from '@nestjs/microservices';
import {
  ORDERS_PATTERNS, ORDER_EVENTS, QUEUES,
  CheckoutCommand, FindMyOrdersCommand, FindOneOrderCommand, CancelOrderCommand,
  OrderPaymentStatusEvent,
} from '@app/contracts';
import { consumeWithRetry } from '@app/observability';
import { OrdersService } from './orders.service';

@Controller()
export class OrdersController {
  private readonly logger = new Logger(OrdersController.name);

  constructor(private readonly ordersService: OrdersService) {}

  private ack(context: RmqContext): void {
    context.getChannelRef().ack(context.getMessage());
  }

  // ── Commands (request/response) ──────────────────────────────────────────
  @MessagePattern(ORDERS_PATTERNS.CHECKOUT)
  async checkout(@Payload() cmd: CheckoutCommand, @Ctx() ctx: RmqContext) {
    try {
      return await this.ordersService.checkout(cmd);
    } finally {
      this.ack(ctx);
    }
  }

  @MessagePattern(ORDERS_PATTERNS.FIND_MY)
  async findMy(@Payload() cmd: FindMyOrdersCommand, @Ctx() ctx: RmqContext) {
    try {
      return await this.ordersService.getMyOrders(cmd.userId, cmd.page, cmd.limit);
    } finally {
      this.ack(ctx);
    }
  }

  @MessagePattern(ORDERS_PATTERNS.FIND_ONE)
  async findOne(@Payload() cmd: FindOneOrderCommand, @Ctx() ctx: RmqContext) {
    try {
      return await this.ordersService.findById(cmd.orderId, cmd.userId, cmd.role);
    } finally {
      this.ack(ctx);
    }
  }

  @MessagePattern(ORDERS_PATTERNS.CANCEL)
  async cancel(@Payload() cmd: CancelOrderCommand, @Ctx() ctx: RmqContext) {
    try {
      return await this.ordersService.cancel(cmd.orderId, cmd.userId);
    } finally {
      this.ack(ctx);
    }
  }

  @MessagePattern(ORDERS_PATTERNS.DASHBOARD_STATS)
  async dashboard(@Ctx() ctx: RmqContext) {
    try {
      return await this.ordersService.getDashboardStats();
    } finally {
      this.ack(ctx);
    }
  }

  // ── Cross-service events from payments-service (retry + DLQ on failure) ───
  @EventPattern(ORDER_EVENTS.PAYMENT_SUCCEEDED)
  onPaymentSucceeded(@Payload() evt: OrderPaymentStatusEvent, @Ctx() ctx: RmqContext) {
    return consumeWithRetry(ctx, () => this.ordersService.markPaymentStatus(evt.paymentIntentId, 'paid'), {
      queue: QUEUES.ORDERS,
      logger: this.logger,
    });
  }

  @EventPattern(ORDER_EVENTS.PAYMENT_FAILED)
  onPaymentFailed(@Payload() evt: OrderPaymentStatusEvent, @Ctx() ctx: RmqContext) {
    return consumeWithRetry(ctx, () => this.ordersService.markPaymentStatus(evt.paymentIntentId, 'failed'), {
      queue: QUEUES.ORDERS,
      logger: this.logger,
    });
  }
}
