import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuration } from '@app/contracts';
import { buildLoggerModule, ObservabilityHealthModule } from '@app/observability';
import { MailerController } from './mailer.controller';
import { EmailService } from './email.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
    }),

    buildLoggerModule('mailer-service'),
    ObservabilityHealthModule.forService({ serviceName: 'mailer-service', checkMongo: false }),
  ],
  controllers: [MailerController],
  providers: [EmailService],
})
export class MailerServiceModule {}
