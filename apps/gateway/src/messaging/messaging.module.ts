// Registers the three ClientProxy instances the gateway uses to talk to the
// microservices over RabbitMQ. Marked @Global so controllers (orders, payment,
// analytics) and services (auth, chat) can inject them without re-importing.
import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { CLIENTS, QUEUES } from '@app/contracts';

@Global()
@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: CLIENTS.ORDERS,
        imports: [ConfigModule],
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
        name: CLIENTS.PAYMENTS,
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.RMQ,
          options: {
            urls: [config.get<string>('rabbitmq.url')],
            queue: QUEUES.PAYMENTS,
            queueOptions: { durable: true },
          },
        }),
      },
      {
        name: CLIENTS.MAIL,
        imports: [ConfigModule],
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
  exports: [ClientsModule],
})
export class MessagingModule {}
