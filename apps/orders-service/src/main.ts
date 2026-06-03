import './otel'; // must be first — starts OpenTelemetry before instrumented modules load
// Orders microservice entrypoint. A RabbitMQ consumer (commands + events) that
// also exposes a small HTTP server for health checks.
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { MicroserviceOptions } from '@nestjs/microservices';
import { ValidationPipe } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import { QUEUES } from '@app/contracts';
import { buildConsumerOptionsWithDlx, assertRmqTopology, AllExceptionsRpcFilter } from '@app/observability';
import { OrdersServiceModule } from './orders-service.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(OrdersServiceModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  const config = app.get(ConfigService);
  const url = config.get<string>('rabbitmq.url');

  // Declare dead-letter/retry topology before consuming.
  await assertRmqTopology(url, QUEUES.ORDERS);

  app.useGlobalFilters(new AllExceptionsRpcFilter());
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  app.connectMicroservice<MicroserviceOptions>(buildConsumerOptionsWithDlx(url, QUEUES.ORDERS));
  app.enableShutdownHooks();

  await app.startAllMicroservices();
  const healthPort = Number(process.env.ORDERS_HEALTH_PORT ?? 3011);
  await app.listen(healthPort);

  app.get(Logger).log(`🛒 orders-service: RMQ "${QUEUES.ORDERS}" + health on :${healthPort}`);
}

bootstrap();
