import './otel'; // must be first — starts OpenTelemetry before instrumented modules load
// Mailer microservice entrypoint. RabbitMQ event consumer (the only SMTP client)
// + HTTP health endpoint.
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { MicroserviceOptions } from '@nestjs/microservices';
import { Logger } from 'nestjs-pino';
import { QUEUES } from '@app/contracts';
import { buildConsumerOptionsWithDlx, assertRmqTopology, AllExceptionsRpcFilter } from '@app/observability';
import { MailerServiceModule } from './mailer-service.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(MailerServiceModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  const config = app.get(ConfigService);
  const url = config.get<string>('rabbitmq.url');

  await assertRmqTopology(url, QUEUES.MAIL);

  app.useGlobalFilters(new AllExceptionsRpcFilter());
  app.connectMicroservice<MicroserviceOptions>(buildConsumerOptionsWithDlx(url, QUEUES.MAIL));
  app.enableShutdownHooks();

  await app.startAllMicroservices();
  const healthPort = Number(process.env.MAILER_HEALTH_PORT ?? 3013);
  await app.listen(healthPort);

  app.get(Logger).log(`📧 mailer-service: RMQ "${QUEUES.MAIL}" + health on :${healthPort}`);
}

bootstrap();
