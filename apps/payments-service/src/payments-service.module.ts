import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { configuration, CLIENTS, QUEUES } from '@app/contracts';
import { buildLoggerModule, ObservabilityHealthModule } from '@app/observability';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
    }),

    buildLoggerModule('payments-service'),
    ObservabilityHealthModule.forService({ serviceName: 'payments-service', checkMongo: false }),

    // Producer clients: notify the orders-service of payment results, and the
    // mailer-service when a payment fails. (No MongoDB — payments holds no state
    // of its own; Stripe is the source of truth.)
    ClientsModule.registerAsync([
      {
        name: CLIENTS.ORDERS,
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.RMQ,
          options: {
            urls: [config.get<string>('rabbitmq.url')],
            queue: QUEUES.ORDERS,
            queueOptions: { durable: true },
          },
        }),
      },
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
  controllers: [PaymentsController],
  providers: [PaymentsService],
})
export class PaymentsServiceModule {}
