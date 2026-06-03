// Gateway Orders controller — owns NO business logic. It authenticates the HTTP
// request (global JwtAuthGuard), then delegates to the orders-service over
// RabbitMQ via request/response (ClientProxy.send). Returning the Observable lets
// Nest stream the reply straight through the TransformInterceptor.
import { Controller, Post, Get, Patch, Param, Body, Query, Inject } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { rpcCall } from '@app/observability';
import {
  CLIENTS, ORDERS_PATTERNS, AuthUser,
  CheckoutCommand, FindMyOrdersCommand, FindOneOrderCommand, CancelOrderCommand,
} from '@app/contracts';

@Controller('orders')
export class OrdersController {
  constructor(@Inject(CLIENTS.ORDERS) private readonly ordersClient: ClientProxy) {}

  @Post('checkout')
  checkout(@CurrentUser() user: AuthUser, @Body() body: any) {
    const payload: CheckoutCommand = {
      user,
      shippingAddress: body.shippingAddress,
      paymentMethod: body.paymentMethod,
      paymentIntentId: body.paymentIntentId,
      couponCode: body.couponCode,
      notes: body.notes,
    };
    return this.ordersClient.send(ORDERS_PATTERNS.CHECKOUT, payload).pipe(rpcCall());
  }

  @Get('my-orders')
  getMyOrders(
    @CurrentUser('sub') userId: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const payload: FindMyOrdersCommand = { userId, page, limit };
    return this.ordersClient.send(ORDERS_PATTERNS.FIND_MY, payload).pipe(rpcCall());
  }

  @Get(':id')
  findOne(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('role') role: string,
  ) {
    const payload: FindOneOrderCommand = { orderId: id, userId, role };
    return this.ordersClient.send(ORDERS_PATTERNS.FIND_ONE, payload).pipe(rpcCall());
  }

  @Patch(':id/cancel')
  cancel(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser('sub') userId: string) {
    const payload: CancelOrderCommand = { orderId: id, userId };
    return this.ordersClient.send(ORDERS_PATTERNS.CANCEL, payload).pipe(rpcCall());
  }
}
