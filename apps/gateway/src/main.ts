import './otel'; // must be first — starts OpenTelemetry before instrumented modules load
// TOPIC: NestJS Security — Helmet, CORS, global validation pipe, raw body for Stripe
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import helmet from 'helmet';
import * as compression from 'compression';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // rawBody needed for Stripe webhook signature verification
    rawBody: true,
    bufferLogs: true, // buffer early logs until the pino logger is attached
  });

  // Route all framework + app logs through pino (structured JSON + trace context).
  app.useLogger(app.get(Logger));

  // ── Security headers (Helmet) ─────────────────────────────────────────────
  app.use(
    helmet({
      contentSecurityPolicy: process.env.NODE_ENV === 'production',
      crossOriginEmbedderPolicy: false, // allow Stripe iframes
    })
  );

  // ── CORS ──────────────────────────────────────────────────────────────────
  app.enableCors({
    origin: (process.env.FRONTEND_URL ?? 'http://localhost:4200').split(','),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'PUT', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Skip-Loading'],
  });

  // ── Response compression ──────────────────────────────────────────────────
  app.use(compression());

  // ── Global prefix & versioning ────────────────────────────────────────────
  app.setGlobalPrefix('api');

  // ── Global validation pipe ────────────────────────────────────────────────
  // whitelist strips unknown properties; transform converts query params to typed primitives
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    })
  );

  // ── Shutdown hooks (for graceful Mongoose disconnect) ─────────────────────
  app.enableShutdownHooks();

  const port = process.env.PORT ?? 3000;
  await app.listen(port);

  console.log(`🚀 EcomStore API running on http://localhost:${port}/api`);
  console.log(`🌐 Environment: ${process.env.NODE_ENV ?? 'development'}`);
}

bootstrap();
