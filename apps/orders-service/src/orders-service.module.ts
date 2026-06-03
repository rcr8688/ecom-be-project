import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { configuration, CLIENTS, QUEUES } from '@app/contracts';
import { buildLoggerModule, ObservabilityHealthModule } from '@app/observability';
import { Order, OrderSchema, Cart, CartSchema, Product, ProductSchema } from '@app/schemas';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
    }),

    buildLoggerModule('orders-service'),
    ObservabilityHealthModule.forService({ serviceName: 'orders-service', checkMongo: true }),

    // Shared MongoDB — same connection string as the gateway/other services.
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get('database.uri'),
        ...config.get('database.options'),
      }),
    }),

    MongooseModule.forFeature([
      { name: Order.name, schema: OrderSchema },
      { name: Cart.name, schema: CartSchema },
      { name: Product.name, schema: ProductSchema },
    ]),

    // This service is also a PRODUCER: it emits mail events to the mailer queue.
    ClientsModule.registerAsync([
      {
        name: CLIENTS.MAIL,
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.RMQ,
          options: {
            urls: [config.get<string>('rabbitmq.url')],
            queue: QUEUES.MAIL,
            queueOptions: { durable: true },
          },
        }),
      },
    ]),
  ],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersServiceModule {}
