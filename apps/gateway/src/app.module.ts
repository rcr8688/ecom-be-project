// TOPIC: NestJS App Module — wires all modules, global guards, rate limiting
import { Module, NestModule, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from '@nestjs/core';

import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { CacheControlMiddleware } from './common/middleware/cache-control.middleware';
import { StartupValidatorService } from './common/startup/startup-validator.service';

import { configuration } from '@app/contracts';
import { buildLoggerModule, ObservabilityHealthModule } from '@app/observability';
import { MessagingModule } from './messaging/messaging.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProductsModule } from './modules/products/products.module';
import { OrdersModule } from './modules/orders/orders.module';
import { CartModule } from './modules/cart/cart.module';
import { ChatModule } from './modules/chat/chat.module';
import { PaymentModule } from './modules/payment/payment.module';

import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ConfigController } from './modules/users/users.controller';
import { AnalyticsController } from './modules/analytics/analytics.controller';

@Module({
  imports: [
    // ── Global config ────────────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
    }),

    // ── Structured logging (pino) + health endpoints ─────────────────────
    buildLoggerModule('gateway'),
    ObservabilityHealthModule.forService({ serviceName: 'gateway', checkMongo: true }),

    // ── MongoDB via Mongoose ─────────────────────────────────────────────
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get('database.uri'),
        ...configService.get('database.options'),
      }),
    }),

    // ── Rate limiting (global) ───────────────────────────────────────────
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),

    // ── RabbitMQ client proxies (ORDERS / PAYMENTS / MAIL), global ────────
    MessagingModule,

    // ── Feature modules ──────────────────────────────────────────────────
    AuthModule,
    ProductsModule,
    OrdersModule,
    CartModule,
    ChatModule,
    PaymentModule,
  ],

  controllers: [ConfigController, AnalyticsController],

  providers: [
    // ── Global guards (applied to every route) ───────────────────────────
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: RolesGuard },

    // ── Global interceptors ──────────────────────────────────────────────
    // (request logging is handled by pino-http with trace context, so the old
    //  LoggingInterceptor is no longer registered.)
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },

    // ── Global exception filter ──────────────────────────────────────────
    { provide: APP_FILTER, useClass: HttpExceptionFilter },

    // ── Startup validation (OnApplicationBootstrap) ──────────────────────
    StartupValidatorService,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');

    consumer
      .apply(CacheControlMiddleware)
      .forRoutes(
        { path: 'products', method: RequestMethod.GET },
        { path: 'products/*', method: RequestMethod.GET },
      );
  }
}
