// Thin gateway module: just the HTTP controller. No Mongoose, no service —
// order data lives in the orders-service, reached via the global MessagingModule.
import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';

@Module({
  controllers: [OrdersController],
})
export class OrdersModule {}
