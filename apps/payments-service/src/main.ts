import './otel'; // must be first — starts OpenTelemetry before instrumented modules load
// Payments microservice entrypoint. RabbitMQ consumer + HTTP health endpoint.
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { MicroserviceOptions } from '@nestjs/microservices';
import { Logger } from 'nestjs-pino';
import { QUEUES } from '@app/contracts';
import { buildConsumerOptionsWithDlx, assertRmqTopology, AllExceptionsRpcFilter } from '@app/observability';
import { PaymentsServiceModule } from './payments-service.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(PaymentsServiceModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  const config = app.get(ConfigService);
  const url = config.get<string>('rabbitmq.url');

  await assertRmqTopology(url, QUEUES.PAYMENTS);

  app.useGlobalFilters(new AllExceptionsRpcFilter());
  app.connectMicroservice<MicroserviceOptions>(buildConsumerOptionsWithDlx(url, QUEUES.PAYMENTS));
  app.enableShutdownHooks();

  await app.startAllMicroservices();
  const healthPort = Number(process.env.PAYMENTS_HEALTH_PORT ?? 3012);
  await app.listen(healthPort);

  app.get(Logger).log(`💳 payments-service: RMQ "${QUEUES.PAYMENTS}" + health on :${healthPort}`);
}

bootstrap();
