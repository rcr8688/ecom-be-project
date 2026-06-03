/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ([
/* 0 */,
/* 1 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
const observability_1 = __webpack_require__(2);
(0, observability_1.startTracing)('gateway');


/***/ }),
/* 2 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
__exportStar(__webpack_require__(3), exports);
__exportStar(__webpack_require__(10), exports);
__exportStar(__webpack_require__(14), exports);
__exportStar(__webpack_require__(18), exports);
__exportStar(__webpack_require__(20), exports);
__exportStar(__webpack_require__(23), exports);
__exportStar(__webpack_require__(22), exports);


/***/ }),
/* 3 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.startTracing = startTracing;
const sdk_node_1 = __webpack_require__(4);
const auto_instrumentations_node_1 = __webpack_require__(5);
const exporter_trace_otlp_http_1 = __webpack_require__(6);
const exporter_metrics_otlp_http_1 = __webpack_require__(7);
const sdk_metrics_1 = __webpack_require__(8);
const resources_1 = __webpack_require__(9);
let sdk;
function startTracing(serviceName) {
    if (sdk)
        return;
    const otlpBase = process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? 'http://localhost:4318';
    sdk = new sdk_node_1.NodeSDK({
        resource: new resources_1.Resource({
            'service.name': serviceName,
            'service.version': process.env.APP_VERSION ?? '0.0.0',
            'deployment.environment': process.env.NODE_ENV ?? 'development',
        }),
        traceExporter: new exporter_trace_otlp_http_1.OTLPTraceExporter({ url: `${otlpBase}/v1/traces` }),
        metricReader: new sdk_metrics_1.PeriodicExportingMetricReader({
            exporter: new exporter_metrics_otlp_http_1.OTLPMetricExporter({ url: `${otlpBase}/v1/metrics` }),
            exportIntervalMillis: 15000,
        }),
        instrumentations: [
            (0, auto_instrumentations_node_1.getNodeAutoInstrumentations)({
                '@opentelemetry/instrumentation-fs': { enabled: false },
            }),
        ],
    });
    sdk.start();
    const shutdown = () => {
        sdk?.shutdown().catch(() => undefined).finally(() => process.exit(0));
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
}


/***/ }),
/* 4 */
/***/ ((module) => {

module.exports = require("@opentelemetry/sdk-node");

/***/ }),
/* 5 */
/***/ ((module) => {

module.exports = require("@opentelemetry/auto-instrumentations-node");

/***/ }),
/* 6 */
/***/ ((module) => {

module.exports = require("@opentelemetry/exporter-trace-otlp-http");

/***/ }),
/* 7 */
/***/ ((module) => {

module.exports = require("@opentelemetry/exporter-metrics-otlp-http");

/***/ }),
/* 8 */
/***/ ((module) => {

module.exports = require("@opentelemetry/sdk-metrics");

/***/ }),
/* 9 */
/***/ ((module) => {

module.exports = require("@opentelemetry/resources");

/***/ }),
/* 10 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.CORRELATION_BAGGAGE_KEY = exports.CORRELATION_ID_HEADER = void 0;
exports.buildLoggerModule = buildLoggerModule;
const nestjs_pino_1 = __webpack_require__(11);
const api_1 = __webpack_require__(12);
const crypto_1 = __webpack_require__(13);
exports.CORRELATION_ID_HEADER = 'x-request-id';
exports.CORRELATION_BAGGAGE_KEY = 'correlation_id';
function traceContextMixin() {
    const out = {};
    const span = api_1.trace.getSpan(api_1.context.active());
    if (span) {
        const sc = span.spanContext();
        out.trace_id = sc.traceId;
        out.span_id = sc.spanId;
    }
    const correlationId = api_1.propagation
        .getBaggage(api_1.context.active())
        ?.getEntry(exports.CORRELATION_BAGGAGE_KEY)?.value;
    if (correlationId)
        out.correlation_id = correlationId;
    return out;
}
function buildTransport(serviceName) {
    const targets = [{ target: 'pino/file', options: { destination: 1 }, level: process.env.LOG_LEVEL ?? 'info' }];
    if (process.env.LOG_PRETTY === 'true') {
        targets[0] = { target: 'pino-pretty', options: { singleLine: true } };
    }
    if (process.env.LOKI_URL) {
        targets.push({
            target: 'pino-loki',
            level: process.env.LOG_LEVEL ?? 'info',
            options: {
                host: process.env.LOKI_URL,
                batching: true,
                interval: 5,
                labels: { service: serviceName, env: process.env.NODE_ENV ?? 'development' },
            },
        });
    }
    return { targets };
}
function buildLoggerModule(serviceName) {
    const isProd = process.env.NODE_ENV === 'production';
    const params = {
        pinoHttp: {
            name: serviceName,
            level: process.env.LOG_LEVEL ?? (isProd ? 'info' : 'debug'),
            transport: buildTransport(serviceName),
            autoLogging: true,
            redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body.password'],
            mixin: traceContextMixin,
            genReqId: (req) => {
                const existing = req.headers?.[exports.CORRELATION_ID_HEADER];
                return (Array.isArray(existing) ? existing[0] : existing)?.trim() || (0, crypto_1.randomUUID)();
            },
            customProps: () => ({ service: serviceName }),
        },
    };
    return nestjs_pino_1.LoggerModule.forRoot(params);
}


/***/ }),
/* 11 */
/***/ ((module) => {

module.exports = require("nestjs-pino");

/***/ }),
/* 12 */
/***/ ((module) => {

module.exports = require("@opentelemetry/api");

/***/ }),
/* 13 */
/***/ ((module) => {

module.exports = require("crypto");

/***/ }),
/* 14 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.AllExceptionsRpcFilter = void 0;
const common_1 = __webpack_require__(15);
const microservices_1 = __webpack_require__(16);
const rxjs_1 = __webpack_require__(17);
function toPayload(exception) {
    if (exception instanceof common_1.HttpException) {
        const res = exception.getResponse();
        const status = exception.getStatus();
        return {
            statusCode: status,
            message: typeof res === 'string' ? res : res.message ?? exception.message,
            error: (typeof res === 'object' && res.error) || common_1.HttpStatus[status] || 'Error',
        };
    }
    if (exception instanceof microservices_1.RpcException) {
        const err = exception.getError();
        return typeof err === 'object'
            ? err
            : { statusCode: 500, message: String(err), error: 'RpcException' };
    }
    return {
        statusCode: 500,
        message: exception?.message ?? 'Internal microservice error',
        error: 'InternalServerError',
    };
}
let AllExceptionsRpcFilter = class AllExceptionsRpcFilter {
    catch(exception, host) {
        const payload = toPayload(exception);
        if (host.getType() === 'http') {
            const res = host.switchToHttp().getResponse();
            res.status(payload.statusCode).json({ ...payload, timestamp: new Date().toISOString() });
            return;
        }
        return (0, rxjs_1.throwError)(() => payload);
    }
};
exports.AllExceptionsRpcFilter = AllExceptionsRpcFilter;
exports.AllExceptionsRpcFilter = AllExceptionsRpcFilter = __decorate([
    (0, common_1.Catch)()
], AllExceptionsRpcFilter);


/***/ }),
/* 15 */
/***/ ((module) => {

module.exports = require("@nestjs/common");

/***/ }),
/* 16 */
/***/ ((module) => {

module.exports = require("@nestjs/microservices");

/***/ }),
/* 17 */
/***/ ((module) => {

module.exports = require("rxjs");

/***/ }),
/* 18 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.rpcCall = rpcCall;
const common_1 = __webpack_require__(15);
const rxjs_1 = __webpack_require__(17);
const operators_1 = __webpack_require__(19);
const DEFAULT_TIMEOUT_MS = Number(process.env.RPC_TIMEOUT_MS ?? 10000);
function rpcCall(timeoutMs = DEFAULT_TIMEOUT_MS) {
    return (source) => source.pipe((0, operators_1.timeout)({ each: timeoutMs }), (0, operators_1.catchError)((err) => {
        if (err instanceof rxjs_1.TimeoutError) {
            return (0, rxjs_1.throwError)(() => new common_1.ServiceUnavailableException('Upstream service did not respond in time'));
        }
        const payload = err;
        if (payload && typeof payload.statusCode === 'number') {
            return (0, rxjs_1.throwError)(() => new common_1.HttpException({ statusCode: payload.statusCode, message: payload.message, error: payload.error }, payload.statusCode));
        }
        return (0, rxjs_1.throwError)(() => new common_1.ServiceUnavailableException('Upstream service unavailable'));
    }));
}


/***/ }),
/* 19 */
/***/ ((module) => {

module.exports = require("rxjs/operators");

/***/ }),
/* 20 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.dlxNames = dlxNames;
exports.buildConsumerOptionsWithDlx = buildConsumerOptionsWithDlx;
exports.assertRmqTopology = assertRmqTopology;
exports.consumeWithRetry = consumeWithRetry;
const microservices_1 = __webpack_require__(16);
const amqp = __webpack_require__(21);
const metrics_1 = __webpack_require__(22);
function dlxNames(queue) {
    return { dlx: `${queue}.dlx`, dlq: `${queue}.dlq`, retry: `${queue}.retry` };
}
function buildConsumerOptionsWithDlx(url, queue) {
    const { dlx } = dlxNames(queue);
    return {
        transport: microservices_1.Transport.RMQ,
        options: {
            urls: [url],
            queue,
            noAck: false,
            prefetchCount: 1,
            queueOptions: {
                durable: true,
                arguments: { 'x-dead-letter-exchange': dlx },
            },
        },
    };
}
async function assertRmqTopology(url, queue) {
    const { dlx, dlq, retry } = dlxNames(queue);
    const connection = await amqp.connect(url);
    const channel = await connection.createChannel();
    try {
        await channel.assertExchange(dlx, 'fanout', { durable: true });
        await channel.assertQueue(dlq, { durable: true });
        await channel.bindQueue(dlq, dlx, '');
        await channel.assertQueue(retry, {
            durable: true,
            arguments: {
                'x-dead-letter-exchange': '',
                'x-dead-letter-routing-key': queue,
            },
        });
    }
    finally {
        await channel.close();
        await connection.close();
    }
}
async function consumeWithRetry(ctx, work, opts) {
    const channel = ctx.getChannelRef();
    const message = ctx.getMessage();
    const { queue, maxAttempts = 3, baseBackoffMs = 2000, logger } = opts;
    const { retry } = dlxNames(queue);
    const pattern = String(message.properties?.headers?.['x-pattern'] ?? 'event');
    try {
        await work();
        channel.ack(message);
        metrics_1.MessageMetrics.consumed({ queue, pattern });
    }
    catch (err) {
        metrics_1.MessageMetrics.failed({ queue, pattern });
        const attempt = Number(message.properties?.headers?.['x-attempt'] ?? 0);
        if (attempt < maxAttempts) {
            const delay = baseBackoffMs * Math.pow(2, attempt);
            channel.sendToQueue(retry, message.content, {
                persistent: true,
                expiration: String(delay),
                headers: { ...(message.properties?.headers ?? {}), 'x-attempt': attempt + 1 },
            });
            channel.ack(message);
            metrics_1.MessageMetrics.retried({ queue, pattern });
            logger?.warn(`Handler failed; scheduled retry ${attempt + 1}/${maxAttempts} in ${delay}ms — ${err?.message}`);
        }
        else {
            channel.nack(message, false, false);
            metrics_1.MessageMetrics.deadLettered({ queue, pattern });
            logger?.error(`Handler failed after ${maxAttempts} attempts; dead-lettered — ${err?.message}`);
        }
    }
}


/***/ }),
/* 21 */
/***/ ((module) => {

module.exports = require("amqplib");

/***/ }),
/* 22 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.MessageMetrics = void 0;
const api_1 = __webpack_require__(12);
const meter = api_1.metrics.getMeter('ecom.messaging');
const consumed = meter.createCounter('messaging_consumed_total', {
    description: 'RMQ messages successfully processed',
});
const failed = meter.createCounter('messaging_failed_total', {
    description: 'RMQ message handlers that threw (before retry/DLQ decision)',
});
const retried = meter.createCounter('messaging_retried_total', {
    description: 'RMQ messages rescheduled for retry',
});
const deadLettered = meter.createCounter('messaging_dead_lettered_total', {
    description: 'RMQ messages sent to the dead-letter queue after exhausting retries',
});
exports.MessageMetrics = {
    consumed: (attrs = {}) => consumed.add(1, attrs),
    failed: (attrs = {}) => failed.add(1, attrs),
    retried: (attrs = {}) => retried.add(1, attrs),
    deadLettered: (attrs = {}) => deadLettered.add(1, attrs),
};


/***/ }),
/* 23 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var ObservabilityHealthModule_1;
var _a, _b, _c, _d;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ObservabilityHealthModule = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
const terminus_1 = __webpack_require__(25);
const microservices_1 = __webpack_require__(16);
const HEALTH_OPTS = 'HEALTH_OPTS';
let HealthController = class HealthController {
    constructor(health, micro, mongoose, config, opts) {
        this.health = health;
        this.micro = micro;
        this.mongoose = mongoose;
        this.config = config;
        this.opts = opts;
    }
    check() {
        const rmqUrl = this.config.get('rabbitmq.url') ?? 'amqp://guest:guest@localhost:5672';
        const checks = [
            () => this.micro.pingCheck('rabbitmq', {
                transport: microservices_1.Transport.RMQ,
                options: { urls: [rmqUrl] },
                timeout: 3000,
            }),
        ];
        if (this.opts.checkMongo) {
            checks.push(() => this.mongoose.pingCheck('mongodb', { timeout: 3000 }));
        }
        return this.health.check(checks);
    }
    live() {
        return this.health.check([]);
    }
};
__decorate([
    (0, common_1.Get)(),
    (0, terminus_1.HealthCheck)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], HealthController.prototype, "check", null);
__decorate([
    (0, common_1.Get)('live'),
    (0, terminus_1.HealthCheck)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], HealthController.prototype, "live", null);
HealthController = __decorate([
    (0, common_1.Controller)('health'),
    __param(4, (0, common_1.Inject)(HEALTH_OPTS)),
    __metadata("design:paramtypes", [typeof (_a = typeof terminus_1.HealthCheckService !== "undefined" && terminus_1.HealthCheckService) === "function" ? _a : Object, typeof (_b = typeof terminus_1.MicroserviceHealthIndicator !== "undefined" && terminus_1.MicroserviceHealthIndicator) === "function" ? _b : Object, typeof (_c = typeof terminus_1.MongooseHealthIndicator !== "undefined" && terminus_1.MongooseHealthIndicator) === "function" ? _c : Object, typeof (_d = typeof config_1.ConfigService !== "undefined" && config_1.ConfigService) === "function" ? _d : Object, Object])
], HealthController);
let ObservabilityHealthModule = ObservabilityHealthModule_1 = class ObservabilityHealthModule {
    static forService(opts) {
        return {
            module: ObservabilityHealthModule_1,
            imports: [terminus_1.TerminusModule],
            controllers: [HealthController],
            providers: [{ provide: HEALTH_OPTS, useValue: opts }],
        };
    }
};
exports.ObservabilityHealthModule = ObservabilityHealthModule;
exports.ObservabilityHealthModule = ObservabilityHealthModule = ObservabilityHealthModule_1 = __decorate([
    (0, common_1.Module)({})
], ObservabilityHealthModule);


/***/ }),
/* 24 */
/***/ ((module) => {

module.exports = require("@nestjs/config");

/***/ }),
/* 25 */
/***/ ((module) => {

module.exports = require("@nestjs/terminus");

/***/ }),
/* 26 */
/***/ ((module) => {

module.exports = require("@nestjs/core");

/***/ }),
/* 27 */
/***/ ((module) => {

module.exports = require("helmet");

/***/ }),
/* 28 */
/***/ ((module) => {

module.exports = require("compression");

/***/ }),
/* 29 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.AppModule = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
const mongoose_1 = __webpack_require__(30);
const throttler_1 = __webpack_require__(31);
const core_1 = __webpack_require__(26);
const request_id_middleware_1 = __webpack_require__(32);
const cache_control_middleware_1 = __webpack_require__(33);
const startup_validator_service_1 = __webpack_require__(34);
const contracts_1 = __webpack_require__(35);
const observability_1 = __webpack_require__(2);
const messaging_module_1 = __webpack_require__(42);
const auth_module_1 = __webpack_require__(43);
const products_module_1 = __webpack_require__(61);
const orders_module_1 = __webpack_require__(71);
const cart_module_1 = __webpack_require__(73);
const chat_module_1 = __webpack_require__(77);
const payment_module_1 = __webpack_require__(85);
const jwt_auth_guard_1 = __webpack_require__(57);
const roles_guard_1 = __webpack_require__(68);
const transform_interceptor_1 = __webpack_require__(87);
const http_exception_filter_1 = __webpack_require__(88);
const users_controller_1 = __webpack_require__(89);
const analytics_controller_1 = __webpack_require__(90);
let AppModule = class AppModule {
    configure(consumer) {
        consumer.apply(request_id_middleware_1.RequestIdMiddleware).forRoutes('*');
        consumer
            .apply(cache_control_middleware_1.CacheControlMiddleware)
            .forRoutes({ path: 'products', method: common_1.RequestMethod.GET }, { path: 'products/*', method: common_1.RequestMethod.GET });
    }
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
                load: [contracts_1.configuration],
                envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
            }),
            (0, observability_1.buildLoggerModule)('gateway'),
            observability_1.ObservabilityHealthModule.forService({ serviceName: 'gateway', checkMongo: true }),
            mongoose_1.MongooseModule.forRootAsync({
                inject: [config_1.ConfigService],
                useFactory: (configService) => ({
                    uri: configService.get('database.uri'),
                    ...configService.get('database.options'),
                }),
            }),
            throttler_1.ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
            messaging_module_1.MessagingModule,
            auth_module_1.AuthModule,
            products_module_1.ProductsModule,
            orders_module_1.OrdersModule,
            cart_module_1.CartModule,
            chat_module_1.ChatModule,
            payment_module_1.PaymentModule,
        ],
        controllers: [users_controller_1.ConfigController, analytics_controller_1.AnalyticsController],
        providers: [
            { provide: core_1.APP_GUARD, useClass: jwt_auth_guard_1.JwtAuthGuard },
            { provide: core_1.APP_GUARD, useClass: throttler_1.ThrottlerGuard },
            { provide: core_1.APP_GUARD, useClass: roles_guard_1.RolesGuard },
            { provide: core_1.APP_INTERCEPTOR, useClass: transform_interceptor_1.TransformInterceptor },
            { provide: core_1.APP_FILTER, useClass: http_exception_filter_1.HttpExceptionFilter },
            startup_validator_service_1.StartupValidatorService,
        ],
    })
], AppModule);


/***/ }),
/* 30 */
/***/ ((module) => {

module.exports = require("@nestjs/mongoose");

/***/ }),
/* 31 */
/***/ ((module) => {

module.exports = require("@nestjs/throttler");

/***/ }),
/* 32 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.RequestIdMiddleware = exports.REQUEST_ID_HEADER = void 0;
const common_1 = __webpack_require__(15);
const crypto_1 = __webpack_require__(13);
exports.REQUEST_ID_HEADER = 'x-request-id';
let RequestIdMiddleware = class RequestIdMiddleware {
    use(req, res, next) {
        const incoming = req.headers[exports.REQUEST_ID_HEADER];
        const id = (Array.isArray(incoming) ? incoming[0] : incoming)?.trim() || (0, crypto_1.randomUUID)();
        req.requestId = id;
        req.headers[exports.REQUEST_ID_HEADER] = id;
        res.setHeader('X-Request-Id', id);
        next();
    }
};
exports.RequestIdMiddleware = RequestIdMiddleware;
exports.RequestIdMiddleware = RequestIdMiddleware = __decorate([
    (0, common_1.Injectable)()
], RequestIdMiddleware);


/***/ }),
/* 33 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.CacheControlMiddleware = void 0;
const common_1 = __webpack_require__(15);
let CacheControlMiddleware = class CacheControlMiddleware {
    use(_req, res, next) {
        res.setHeader('Cache-Control', 'public, max-age=300');
        next();
    }
};
exports.CacheControlMiddleware = CacheControlMiddleware;
exports.CacheControlMiddleware = CacheControlMiddleware = __decorate([
    (0, common_1.Injectable)()
], CacheControlMiddleware);


/***/ }),
/* 34 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.StartupValidatorService = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
let StartupValidatorService = class StartupValidatorService {
    constructor(config) {
        this.config = config;
        this.logger = new common_1.Logger('Startup');
    }
    onApplicationBootstrap() {
        const env = this.config.get('nodeEnv');
        const issues = [];
        if (this.config.get('jwt.secret') === 'dev-secret-change-in-prod') {
            issues.push('JWT_SECRET is the default dev value');
        }
        if (this.config.get('jwt.refreshSecret') === 'dev-refresh-secret') {
            issues.push('JWT_REFRESH_SECRET is the default dev value');
        }
        if (!this.config.get('stripe.secretKey')) {
            issues.push('STRIPE_SECRET_KEY is empty');
        }
        if (!this.config.get('stripe.webhookSecret')) {
            issues.push('STRIPE_WEBHOOK_SECRET is empty');
        }
        if (!issues.length) {
            this.logger.log(`Startup checks passed (env=${env})`);
            return;
        }
        const summary = issues.map(i => `  - ${i}`).join('\n');
        if (env === 'production') {
            this.logger.error(`Refusing to start in production with insecure config:\n${summary}`);
            throw new Error('Insecure production configuration');
        }
        this.logger.warn(`Startup config warnings (env=${env}):\n${summary}`);
    }
};
exports.StartupValidatorService = StartupValidatorService;
exports.StartupValidatorService = StartupValidatorService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeof (_a = typeof config_1.ConfigService !== "undefined" && config_1.ConfigService) === "function" ? _a : Object])
], StartupValidatorService);


/***/ }),
/* 35 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.configuration = void 0;
var configuration_1 = __webpack_require__(36);
Object.defineProperty(exports, "configuration", ({ enumerable: true, get: function () { return configuration_1.default; } }));
__exportStar(__webpack_require__(37), exports);
__exportStar(__webpack_require__(38), exports);
__exportStar(__webpack_require__(39), exports);
__exportStar(__webpack_require__(40), exports);
__exportStar(__webpack_require__(41), exports);


/***/ }),
/* 36 */
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports["default"] = () => ({
    port: parseInt(process.env.PORT ?? "3000", 10),
    nodeEnv: process.env.NODE_ENV ?? "development",
    database: {
        uri: process.env.MONGODB_URI ?? "mongodb://localhost:27017/ecom",
        options: {
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 5000,
        },
    },
    rabbitmq: {
        url: process.env.RABBITMQ_URL ?? "amqp://guest:guest@localhost:5672",
    },
    jwt: {
        secret: process.env.JWT_SECRET ?? "dev-secret-change-in-prod",
        accessExpiry: process.env.JWT_ACCESS_EXPIRY ?? "15m",
        refreshSecret: process.env.JWT_REFRESH_SECRET ?? "dev-refresh-secret",
        refreshExpiry: process.env.JWT_REFRESH_EXPIRY ?? "7d",
    },
    email: {
        host: process.env.SMTP_HOST ?? "smtp.gmail.com",
        port: parseInt(process.env.SMTP_PORT ?? "587", 10),
        user: process.env.SMTP_USER ?? "",
        password: process.env.SMTP_PASSWORD ?? "",
        from: process.env.EMAIL_FROM ?? "noreply@ecom.com",
    },
    stripe: {
        secretKey: process.env.STRIPE_SECRET_KEY ?? "",
        webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
    },
    redis: {
        host: process.env.REDIS_HOST ?? "localhost",
        port: parseInt(process.env.REDIS_PORT ?? "6379", 10),
    },
    frontend: {
        url: process.env.FRONTEND_URL ?? "http://localhost:4200",
    },
});


/***/ }),
/* 37 */
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.CLIENTS = exports.QUEUES = void 0;
exports.QUEUES = {
    ORDERS: 'orders_queue',
    PAYMENTS: 'payments_queue',
    MAIL: 'mail_queue',
};
exports.CLIENTS = {
    ORDERS: 'ORDERS_CLIENT',
    PAYMENTS: 'PAYMENTS_CLIENT',
    MAIL: 'MAIL_CLIENT',
};


/***/ }),
/* 38 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.buildConsumerOptions = buildConsumerOptions;
exports.buildClientOptions = buildClientOptions;
const microservices_1 = __webpack_require__(16);
function buildConsumerOptions(url, queue) {
    return {
        transport: microservices_1.Transport.RMQ,
        options: {
            urls: [url],
            queue,
            queueOptions: { durable: true },
            noAck: false,
            prefetchCount: 1,
        },
    };
}
function buildClientOptions(url, queue) {
    return {
        transport: microservices_1.Transport.RMQ,
        options: {
            urls: [url],
            queue,
            queueOptions: { durable: true },
            persistent: true,
        },
    };
}


/***/ }),
/* 39 */
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.PAYMENTS_PATTERNS = exports.ORDERS_PATTERNS = void 0;
exports.ORDERS_PATTERNS = {
    CHECKOUT: 'orders.checkout',
    FIND_MY: 'orders.find_my',
    FIND_ONE: 'orders.find_one',
    CANCEL: 'orders.cancel',
    DASHBOARD_STATS: 'orders.dashboard_stats',
};
exports.PAYMENTS_PATTERNS = {
    CREATE_INTENT: 'payments.create_intent',
    HANDLE_WEBHOOK: 'payments.handle_webhook',
};


/***/ }),
/* 40 */
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.MAIL_EVENTS = exports.ORDER_EVENTS = void 0;
exports.ORDER_EVENTS = {
    PAYMENT_SUCCEEDED: 'order.payment_succeeded',
    PAYMENT_FAILED: 'order.payment_failed',
};
exports.MAIL_EVENTS = {
    USER_REGISTERED: 'mail.user_registered',
    PASSWORD_RESET: 'mail.password_reset',
    PASSWORD_CHANGED: 'mail.password_changed',
    CHAT_NOTIFICATION: 'mail.chat_notification',
    ORDER_CONFIRMATION: 'mail.order_confirmation',
    ORDER_CANCELLED: 'mail.order_cancelled',
    ORDER_SHIPPED: 'mail.order_shipped',
    PAYMENT_FAILED: 'mail.payment_failed',
};


/***/ }),
/* 41 */
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));


/***/ }),
/* 42 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.MessagingModule = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
const microservices_1 = __webpack_require__(16);
const contracts_1 = __webpack_require__(35);
let MessagingModule = class MessagingModule {
};
exports.MessagingModule = MessagingModule;
exports.MessagingModule = MessagingModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        imports: [
            microservices_1.ClientsModule.registerAsync([
                {
                    name: contracts_1.CLIENTS.ORDERS,
                    imports: [config_1.ConfigModule],
                    inject: [config_1.ConfigService],
                    useFactory: (config) => ({
                        transport: microservices_1.Transport.RMQ,
                        options: {
                            urls: [config.get('rabbitmq.url')],
                            queue: contracts_1.QUEUES.ORDERS,
                            queueOptions: { durable: true },
                        },
                    }),
                },
                {
                    name: contracts_1.CLIENTS.PAYMENTS,
                    imports: [config_1.ConfigModule],
                    inject: [config_1.ConfigService],
                    useFactory: (config) => ({
                        transport: microservices_1.Transport.RMQ,
                        options: {
                            urls: [config.get('rabbitmq.url')],
                            queue: contracts_1.QUEUES.PAYMENTS,
                            queueOptions: { durable: true },
                        },
                    }),
                },
                {
                    name: contracts_1.CLIENTS.MAIL,
                    imports: [config_1.ConfigModule],
                    inject: [config_1.ConfigService],
                    useFactory: (config) => ({
                        transport: microservices_1.Transport.RMQ,
                        options: {
                            urls: [config.get('rabbitmq.url')],
                            queue: contracts_1.QUEUES.MAIL,
                            queueOptions: { durable: true },
                        },
                    }),
                },
            ]),
        ],
        exports: [microservices_1.ClientsModule],
    })
], MessagingModule);


/***/ }),
/* 43 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.AuthModule = void 0;
const common_1 = __webpack_require__(15);
const jwt_1 = __webpack_require__(44);
const passport_1 = __webpack_require__(45);
const auth_controller_1 = __webpack_require__(46);
const auth_service_1 = __webpack_require__(47);
const jwt_strategy_1 = __webpack_require__(58);
const users_module_1 = __webpack_require__(60);
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = __decorate([
    (0, common_1.Module)({
        imports: [
            users_module_1.UsersModule,
            passport_1.PassportModule.register({ defaultStrategy: 'jwt' }),
            jwt_1.JwtModule.register({}),
        ],
        controllers: [auth_controller_1.AuthController],
        providers: [auth_service_1.AuthService, jwt_strategy_1.JwtStrategy],
        exports: [auth_service_1.AuthService, jwt_1.JwtModule],
    })
], AuthModule);


/***/ }),
/* 44 */
/***/ ((module) => {

module.exports = require("@nestjs/jwt");

/***/ }),
/* 45 */
/***/ ((module) => {

module.exports = require("@nestjs/passport");

/***/ }),
/* 46 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a, _b, _c;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.AuthController = void 0;
const common_1 = __webpack_require__(15);
const throttler_1 = __webpack_require__(31);
const auth_service_1 = __webpack_require__(47);
const login_dto_1 = __webpack_require__(52);
const register_dto_1 = __webpack_require__(55);
const common_2 = __webpack_require__(15);
const jwt_auth_guard_1 = __webpack_require__(57);
const Public = () => (0, common_2.SetMetadata)(jwt_auth_guard_1.IS_PUBLIC_KEY, true);
let AuthController = class AuthController {
    constructor(authService) {
        this.authService = authService;
    }
    register(dto) {
        return this.authService.register(dto);
    }
    login(dto) {
        return this.authService.login(dto);
    }
    refresh(refreshToken) {
        return this.authService.refresh(refreshToken);
    }
    verifyEmail(token) {
        return this.authService.verifyEmail(token);
    }
    forgotPassword(email) {
        return this.authService.forgotPassword(email);
    }
    resetPassword(token, password) {
        return this.authService.resetPassword(token, password);
    }
};
exports.AuthController = AuthController;
__decorate([
    Public(),
    (0, common_1.Post)('register'),
    (0, throttler_1.Throttle)({ default: { limit: 5, ttl: 60000 } }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_b = typeof register_dto_1.RegisterDto !== "undefined" && register_dto_1.RegisterDto) === "function" ? _b : Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "register", null);
__decorate([
    Public(),
    (0, common_1.Post)('login'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60000 } }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_c = typeof login_dto_1.LoginDto !== "undefined" && login_dto_1.LoginDto) === "function" ? _c : Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "login", null);
__decorate([
    Public(),
    (0, common_1.Post)('refresh'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)('refreshToken')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "refresh", null);
__decorate([
    Public(),
    (0, common_1.Get)('verify-email'),
    __param(0, (0, common_1.Query)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "verifyEmail", null);
__decorate([
    Public(),
    (0, common_1.Post)('forgot-password'),
    (0, throttler_1.Throttle)({ default: { limit: 3, ttl: 60000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)('email')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "forgotPassword", null);
__decorate([
    Public(),
    (0, common_1.Post)('reset-password'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)('token')),
    __param(1, (0, common_1.Body)('password')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "resetPassword", null);
exports.AuthController = AuthController = __decorate([
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [typeof (_a = typeof auth_service_1.AuthService !== "undefined" && auth_service_1.AuthService) === "function" ? _a : Object])
], AuthController);


/***/ }),
/* 47 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a, _b, _c, _d;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.AuthService = void 0;
const common_1 = __webpack_require__(15);
const jwt_1 = __webpack_require__(44);
const config_1 = __webpack_require__(24);
const microservices_1 = __webpack_require__(16);
const bcrypt = __webpack_require__(48);
const crypto = __webpack_require__(13);
const user_repository_1 = __webpack_require__(49);
const contracts_1 = __webpack_require__(35);
let AuthService = class AuthService {
    constructor(users, jwtService, configService, mailClient) {
        this.users = users;
        this.jwtService = jwtService;
        this.configService = configService;
        this.mailClient = mailClient;
    }
    publishMail(event, payload) {
        this.mailClient.emit(event, payload).subscribe({ error: () => { } });
    }
    async register(dto) {
        const exists = await this.users.findByEmail(dto.email);
        if (exists)
            throw new common_1.ConflictException('Email already registered');
        const user = await this.users.create({
            firstName: dto.firstName,
            lastName: dto.lastName,
            email: dto.email,
            password: dto.password,
            emailVerifyToken: crypto.randomBytes(32).toString('hex'),
        });
        this.publishMail(contracts_1.MAIL_EVENTS.USER_REGISTERED, {
            email: user.email,
            firstName: user.firstName,
            verifyToken: user.emailVerifyToken,
        });
        const tokens = await this.generateTokens(user);
        await this.saveRefreshToken(user._id.toString(), tokens.refreshToken);
        return { user: user.toJSON(), tokens };
    }
    async login(dto) {
        const user = await this.users.findByEmailWithPassword(dto.email);
        if (!user || !user.isActive)
            throw new common_1.UnauthorizedException('Invalid credentials');
        const isPasswordValid = await bcrypt.compare(dto.password, user.password);
        if (!isPasswordValid)
            throw new common_1.UnauthorizedException('Invalid credentials');
        const tokens = await this.generateTokens(user);
        await this.saveRefreshToken(user._id.toString(), tokens.refreshToken);
        return { user: user.toJSON(), tokens };
    }
    async refresh(refreshToken) {
        let payload;
        try {
            payload = this.jwtService.verify(refreshToken, {
                secret: this.configService.get('jwt.refreshSecret'),
            });
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid refresh token');
        }
        const user = await this.users.findByIdWithRefreshToken(payload.sub);
        if (!user || !user.refreshToken)
            throw new common_1.UnauthorizedException('Session expired');
        const isValid = await bcrypt.compare(refreshToken, user.refreshToken);
        if (!isValid)
            throw new common_1.UnauthorizedException('Refresh token reuse detected');
        const tokens = await this.generateTokens(user);
        await this.saveRefreshToken(user._id.toString(), tokens.refreshToken);
        return tokens;
    }
    async verifyEmail(token) {
        const user = await this.users.findByVerifyToken(token);
        if (!user)
            throw new common_1.BadRequestException('Invalid or expired verification token');
        user.isEmailVerified = true;
        user.emailVerifyToken = null;
        await user.save();
        return { message: 'Email verified successfully' };
    }
    async forgotPassword(email) {
        const user = await this.users.findByEmail(email);
        if (!user)
            return;
        const token = crypto.randomBytes(32).toString('hex');
        user.passwordResetToken = token;
        user.passwordResetExpires = new Date(Date.now() + 3600 * 1000);
        await user.save();
        this.publishMail(contracts_1.MAIL_EVENTS.PASSWORD_RESET, {
            email: user.email,
            firstName: user.firstName,
            resetToken: token,
        });
    }
    async resetPassword(token, newPassword) {
        const user = await this.users.findByValidResetToken(token);
        if (!user)
            throw new common_1.BadRequestException('Invalid or expired reset token');
        user.password = newPassword;
        user.passwordResetToken = null;
        user.passwordResetExpires = null;
        user.refreshToken = null;
        await user.save();
        this.publishMail(contracts_1.MAIL_EVENTS.PASSWORD_CHANGED, {
            email: user.email,
            firstName: user.firstName,
        });
    }
    async generateTokens(user) {
        const payload = { sub: user._id.toString(), email: user.email, role: user.role };
        const [accessToken, refreshToken] = await Promise.all([
            this.jwtService.signAsync(payload, {
                secret: this.configService.get('jwt.secret'),
                expiresIn: this.configService.get('jwt.accessExpiry'),
            }),
            this.jwtService.signAsync(payload, {
                secret: this.configService.get('jwt.refreshSecret'),
                expiresIn: this.configService.get('jwt.refreshExpiry'),
            }),
        ]);
        return { accessToken, refreshToken, expiresIn: 900 };
    }
    async saveRefreshToken(userId, token) {
        const hashed = await bcrypt.hash(token, 10);
        await this.users.setRefreshToken(userId, hashed);
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __param(3, (0, common_1.Inject)(contracts_1.CLIENTS.MAIL)),
    __metadata("design:paramtypes", [typeof (_a = typeof user_repository_1.UserRepository !== "undefined" && user_repository_1.UserRepository) === "function" ? _a : Object, typeof (_b = typeof jwt_1.JwtService !== "undefined" && jwt_1.JwtService) === "function" ? _b : Object, typeof (_c = typeof config_1.ConfigService !== "undefined" && config_1.ConfigService) === "function" ? _c : Object, typeof (_d = typeof microservices_1.ClientProxy !== "undefined" && microservices_1.ClientProxy) === "function" ? _d : Object])
], AuthService);


/***/ }),
/* 48 */
/***/ ((module) => {

module.exports = require("bcrypt");

/***/ }),
/* 49 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.UserRepository = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(30);
const mongoose_2 = __webpack_require__(50);
const user_schema_1 = __webpack_require__(51);
let UserRepository = class UserRepository {
    constructor(model) {
        this.model = model;
    }
    create(input) {
        return this.model.create(input);
    }
    findById(id) {
        return this.model.findById(id).exec();
    }
    findByIdLean(id) {
        return this.model.findById(id).lean().exec();
    }
    findByIdWithRefreshToken(id) {
        return this.model.findById(id).select('+refreshToken').exec();
    }
    findByEmail(email) {
        return this.model.findOne({ email }).exec();
    }
    findByEmailWithPassword(email) {
        return this.model.findOne({ email }).select('+password').exec();
    }
    findByVerifyToken(token) {
        return this.model.findOne({ emailVerifyToken: token }).exec();
    }
    findByValidResetToken(token) {
        return this.model.findOne({
            passwordResetToken: token,
            passwordResetExpires: { $gt: new Date() },
        }).exec();
    }
    findManyByIdsLean(ids) {
        return this.model.find({ _id: { $in: ids } }).lean().exec();
    }
    setRefreshToken(id, hashed) {
        return this.model.findByIdAndUpdate(id, { refreshToken: hashed }).exec();
    }
};
exports.UserRepository = UserRepository;
exports.UserRepository = UserRepository = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, mongoose_1.InjectModel)(user_schema_1.User.name)),
    __metadata("design:paramtypes", [typeof (_a = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _a : Object])
], UserRepository);


/***/ }),
/* 50 */
/***/ ((module) => {

module.exports = require("mongoose");

/***/ }),
/* 51 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.UserSchema = exports.User = void 0;
const mongoose_1 = __webpack_require__(30);
const mongoose_2 = __webpack_require__(50);
const bcrypt = __webpack_require__(48);
let User = class User {
    get fullName() {
        return `${this.firstName} ${this.lastName}`;
    }
};
exports.User = User;
__decorate([
    (0, mongoose_1.Prop)({ required: true, trim: true, maxlength: 50 }),
    __metadata("design:type", String)
], User.prototype, "firstName", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, trim: true, maxlength: 50 }),
    __metadata("design:type", String)
], User.prototype, "lastName", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, unique: true, lowercase: true, trim: true }),
    __metadata("design:type", String)
], User.prototype, "email", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, minlength: 6, select: false }),
    __metadata("design:type", String)
], User.prototype, "password", void 0);
__decorate([
    (0, mongoose_1.Prop)({ enum: ['admin', 'customer', 'vendor'], default: 'customer' }),
    __metadata("design:type", String)
], User.prototype, "role", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: null }),
    __metadata("design:type", String)
], User.prototype, "avatar", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: false }),
    __metadata("design:type", Boolean)
], User.prototype, "isEmailVerified", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: true }),
    __metadata("design:type", Boolean)
], User.prototype, "isActive", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: null }),
    __metadata("design:type", String)
], User.prototype, "emailVerifyToken", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: null }),
    __metadata("design:type", String)
], User.prototype, "passwordResetToken", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: null }),
    __metadata("design:type", typeof (_a = typeof Date !== "undefined" && Date) === "function" ? _a : Object)
], User.prototype, "passwordResetExpires", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: null }),
    __metadata("design:type", String)
], User.prototype, "refreshToken", void 0);
__decorate([
    (0, mongoose_1.Prop)([{ type: mongoose_2.Types.ObjectId, ref: 'Address' }]),
    __metadata("design:type", Array)
], User.prototype, "addresses", void 0);
exports.User = User = __decorate([
    (0, mongoose_1.Schema)({
        timestamps: true,
        toJSON: {
            virtuals: true,
            transform: (_doc, ret) => { delete ret.password; delete ret.__v; return ret; },
        },
    })
], User);
exports.UserSchema = mongoose_1.SchemaFactory.createForClass(User);
exports.UserSchema.virtual('fullName').get(function () {
    return `${this.firstName} ${this.lastName}`;
});
exports.UserSchema.pre('save', async function (next) {
    if (!this.isModified('password'))
        return next();
    this.password = await bcrypt.hash(this.password, 12);
    next();
});
exports.UserSchema.methods.comparePassword = async function (plain) {
    return bcrypt.compare(plain, this.password);
};
exports.UserSchema.index({ email: 1 });
exports.UserSchema.index({ role: 1 });
exports.UserSchema.index({ createdAt: -1 });


/***/ }),
/* 52 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.LoginDto = void 0;
const class_validator_1 = __webpack_require__(53);
const class_transformer_1 = __webpack_require__(54);
class LoginDto {
}
exports.LoginDto = LoginDto;
__decorate([
    (0, class_validator_1.IsEmail)(),
    (0, class_transformer_1.Transform)(({ value }) => value?.toLowerCase().trim()),
    __metadata("design:type", String)
], LoginDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(6),
    __metadata("design:type", String)
], LoginDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", Boolean)
], LoginDto.prototype, "rememberMe", void 0);


/***/ }),
/* 53 */
/***/ ((module) => {

module.exports = require("class-validator");

/***/ }),
/* 54 */
/***/ ((module) => {

module.exports = require("class-transformer");

/***/ }),
/* 55 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.RegisterDto = void 0;
const class_validator_1 = __webpack_require__(53);
const class_transformer_1 = __webpack_require__(54);
const match_decorator_1 = __webpack_require__(56);
class RegisterDto {
}
exports.RegisterDto = RegisterDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MinLength)(2),
    (0, class_validator_1.MaxLength)(50),
    __metadata("design:type", String)
], RegisterDto.prototype, "firstName", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.IsNotEmpty)(),
    (0, class_validator_1.MinLength)(2),
    (0, class_validator_1.MaxLength)(50),
    __metadata("design:type", String)
], RegisterDto.prototype, "lastName", void 0);
__decorate([
    (0, class_validator_1.IsEmail)(),
    (0, class_transformer_1.Transform)(({ value }) => value?.toLowerCase().trim()),
    __metadata("design:type", String)
], RegisterDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8),
    (0, class_validator_1.MaxLength)(50),
    (0, class_validator_1.Matches)(/^(?=.*[A-Z])(?=.*\d)/, { message: 'Password must contain at least one uppercase letter and one number' }),
    __metadata("design:type", String)
], RegisterDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, match_decorator_1.Match)('password', { message: 'Passwords do not match' }),
    __metadata("design:type", String)
], RegisterDto.prototype, "confirmPassword", void 0);


/***/ }),
/* 56 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.Match = Match;
const class_validator_1 = __webpack_require__(53);
function Match(property, validationOptions) {
    return (object, propertyName) => {
        (0, class_validator_1.registerDecorator)({
            name: 'match',
            target: object.constructor,
            propertyName,
            constraints: [property],
            options: validationOptions,
            validator: {
                validate(value, args) {
                    const [relatedPropertyName] = args.constraints;
                    const relatedValue = args.object[relatedPropertyName];
                    return value === relatedValue;
                },
            },
        });
    };
}


/***/ }),
/* 57 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.JwtAuthGuard = exports.IS_PUBLIC_KEY = void 0;
const common_1 = __webpack_require__(15);
const passport_1 = __webpack_require__(45);
const core_1 = __webpack_require__(26);
exports.IS_PUBLIC_KEY = 'isPublic';
let JwtAuthGuard = class JwtAuthGuard extends (0, passport_1.AuthGuard)('jwt') {
    constructor(reflector) {
        super();
        this.reflector = reflector;
    }
    canActivate(context) {
        const isPublic = this.reflector.getAllAndOverride(exports.IS_PUBLIC_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (isPublic)
            return true;
        return super.canActivate(context);
    }
    handleRequest(err, user) {
        if (err || !user) {
            throw new common_1.UnauthorizedException('Invalid or expired token');
        }
        return user;
    }
};
exports.JwtAuthGuard = JwtAuthGuard;
exports.JwtAuthGuard = JwtAuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeof (_a = typeof core_1.Reflector !== "undefined" && core_1.Reflector) === "function" ? _a : Object])
], JwtAuthGuard);


/***/ }),
/* 58 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.JwtStrategy = void 0;
const common_1 = __webpack_require__(15);
const passport_1 = __webpack_require__(45);
const passport_jwt_1 = __webpack_require__(59);
const config_1 = __webpack_require__(24);
const user_repository_1 = __webpack_require__(49);
let JwtStrategy = class JwtStrategy extends (0, passport_1.PassportStrategy)(passport_jwt_1.Strategy, 'jwt') {
    constructor(configService, users) {
        super({
            jwtFromRequest: passport_jwt_1.ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: configService.get('jwt.secret'),
        });
        this.users = users;
    }
    async validate(payload) {
        const user = await this.users.findByIdLean(payload.sub);
        if (!user || !user.isActive)
            throw new common_1.UnauthorizedException('User not found or inactive');
        return user;
    }
};
exports.JwtStrategy = JwtStrategy;
exports.JwtStrategy = JwtStrategy = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeof (_a = typeof config_1.ConfigService !== "undefined" && config_1.ConfigService) === "function" ? _a : Object, typeof (_b = typeof user_repository_1.UserRepository !== "undefined" && user_repository_1.UserRepository) === "function" ? _b : Object])
], JwtStrategy);


/***/ }),
/* 59 */
/***/ ((module) => {

module.exports = require("passport-jwt");

/***/ }),
/* 60 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.UsersModule = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(30);
const user_schema_1 = __webpack_require__(51);
const user_repository_1 = __webpack_require__(49);
let UsersModule = class UsersModule {
};
exports.UsersModule = UsersModule;
exports.UsersModule = UsersModule = __decorate([
    (0, common_1.Module)({
        imports: [mongoose_1.MongooseModule.forFeature([{ name: user_schema_1.User.name, schema: user_schema_1.UserSchema }])],
        providers: [user_repository_1.UserRepository],
        exports: [user_repository_1.UserRepository],
    })
], UsersModule);


/***/ }),
/* 61 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ProductsModule = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(30);
const products_controller_1 = __webpack_require__(62);
const products_service_1 = __webpack_require__(63);
const product_schema_1 = __webpack_require__(64);
const review_schema_1 = __webpack_require__(65);
let ProductsModule = class ProductsModule {
};
exports.ProductsModule = ProductsModule;
exports.ProductsModule = ProductsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            mongoose_1.MongooseModule.forFeature([
                { name: product_schema_1.Product.name, schema: product_schema_1.ProductSchema },
                { name: review_schema_1.Review.name, schema: review_schema_1.ReviewSchema },
            ]),
        ],
        controllers: [products_controller_1.ProductsController],
        providers: [products_service_1.ProductsService],
        exports: [products_service_1.ProductsService],
    })
], ProductsModule);


/***/ }),
/* 62 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ProductsController = void 0;
const common_1 = __webpack_require__(15);
const products_service_1 = __webpack_require__(63);
const roles_decorator_1 = __webpack_require__(66);
const role_enum_1 = __webpack_require__(67);
const roles_guard_1 = __webpack_require__(68);
const current_user_decorator_1 = __webpack_require__(69);
const parse_object_id_pipe_1 = __webpack_require__(70);
const common_2 = __webpack_require__(15);
const jwt_auth_guard_1 = __webpack_require__(57);
const Public = () => (0, common_2.SetMetadata)(jwt_auth_guard_1.IS_PUBLIC_KEY, true);
let ProductsController = class ProductsController {
    constructor(productsService) {
        this.productsService = productsService;
    }
    findAll(filters) {
        return this.productsService.findAll(filters);
    }
    getFeatured() {
        return this.productsService.findFeatured();
    }
    findOne(slug) {
        return this.productsService.findBySlug(slug);
    }
    getRelated(id) {
        return this.productsService.findRelated(id);
    }
    addReview(id, userId, body) {
        return this.productsService.addReview(id, userId, body);
    }
    create(body) {
        return this.productsService.create(body);
    }
    update(id, body) {
        return this.productsService.update(id, body);
    }
    remove(id) {
        return this.productsService.remove(id);
    }
};
exports.ProductsController = ProductsController;
__decorate([
    Public(),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_b = typeof products_service_1.ProductFilterDto !== "undefined" && products_service_1.ProductFilterDto) === "function" ? _b : Object]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "findAll", null);
__decorate([
    Public(),
    (0, common_1.Get)('featured'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "getFeatured", null);
__decorate([
    Public(),
    (0, common_1.Get)(':slug'),
    __param(0, (0, common_1.Param)('slug')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "findOne", null);
__decorate([
    Public(),
    (0, common_1.Get)(':id/related'),
    __param(0, (0, common_1.Param)('id', parse_object_id_pipe_1.ParseObjectIdPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "getRelated", null);
__decorate([
    (0, common_1.Post)(':id/reviews'),
    __param(0, (0, common_1.Param)('id', parse_object_id_pipe_1.ParseObjectIdPipe)),
    __param(1, (0, current_user_decorator_1.CurrentUser)('sub')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "addReview", null);
__decorate([
    (0, common_1.Post)(),
    (0, common_1.UseGuards)(roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(role_enum_1.Role.Admin, role_enum_1.Role.Vendor),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, common_1.UseGuards)(roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(role_enum_1.Role.Admin, role_enum_1.Role.Vendor),
    __param(0, (0, common_1.Param)('id', parse_object_id_pipe_1.ParseObjectIdPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, common_1.UseGuards)(roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(role_enum_1.Role.Admin),
    __param(0, (0, common_1.Param)('id', parse_object_id_pipe_1.ParseObjectIdPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "remove", null);
exports.ProductsController = ProductsController = __decorate([
    (0, common_1.Controller)('products'),
    __metadata("design:paramtypes", [typeof (_a = typeof products_service_1.ProductsService !== "undefined" && products_service_1.ProductsService) === "function" ? _a : Object])
], ProductsController);


/***/ }),
/* 63 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ProductsService = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(30);
const mongoose_2 = __webpack_require__(50);
const product_schema_1 = __webpack_require__(64);
const review_schema_1 = __webpack_require__(65);
let ProductsService = class ProductsService {
    constructor(productModel, reviewModel) {
        this.productModel = productModel;
        this.reviewModel = reviewModel;
    }
    async findAll(filters) {
        const { search, category, minPrice, maxPrice, rating, inStock, sort = 'newest', page = 1, limit = 20, } = filters;
        const matchStage = { status: 'active' };
        if (search)
            matchStage['$text'] = { $search: search };
        if (category)
            matchStage['category'] = new mongoose_2.Types.ObjectId(category);
        if (minPrice !== undefined || maxPrice !== undefined) {
            matchStage['price'] = {
                ...(minPrice !== undefined && { $gte: Number(minPrice) }),
                ...(maxPrice !== undefined && { $lte: Number(maxPrice) }),
            };
        }
        if (rating)
            matchStage['rating'] = { $gte: Number(rating) };
        if (inStock === true || inStock === 'true')
            matchStage['stock'] = { $gt: 0 };
        const sortMap = {
            price_asc: { price: 1 },
            price_desc: { price: -1 },
            newest: { createdAt: -1 },
            popular: { reviewCount: -1 },
            rating: { rating: -1 },
        };
        const pipeline = [
            { $match: matchStage },
            {
                $lookup: {
                    from: 'categories',
                    localField: 'category',
                    foreignField: '_id',
                    as: 'category',
                },
            },
            { $unwind: '$category' },
            {
                $addFields: {
                    effectivePrice: {
                        $cond: {
                            if: { $and: [{ $gt: ['$discount', 0] }, { $gt: ['$comparePrice', 0] }] },
                            then: { $multiply: ['$price', { $subtract: [1, { $divide: ['$discount', 100] }] }] },
                            else: '$price',
                        },
                    },
                },
            },
            { $sort: sortMap[sort] },
            {
                $facet: {
                    data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
                    total: [{ $count: 'count' }],
                },
            },
        ];
        const [result] = await this.productModel.aggregate(pipeline);
        const total = result.total[0]?.count ?? 0;
        return {
            data: result.data,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            hasNext: page * limit < total,
            hasPrev: page > 1,
        };
    }
    async findBySlug(slug) {
        const pipeline = [
            { $match: { slug } },
            {
                $lookup: {
                    from: 'categories',
                    localField: 'category',
                    foreignField: '_id',
                    as: 'category',
                },
            },
            { $unwind: '$category' },
            {
                $lookup: {
                    from: 'reviews',
                    localField: '_id',
                    foreignField: 'product',
                    pipeline: [
                        { $sort: { createdAt: -1 } },
                        { $limit: 10 },
                    ],
                    as: 'reviews',
                },
            },
            {
                $addFields: {
                    rating: {
                        $cond: {
                            if: { $gt: [{ $size: '$reviews' }, 0] },
                            then: { $round: [{ $avg: '$reviews.rating' }, 1] },
                            else: 0,
                        },
                    },
                    reviewCount: { $size: '$reviews' },
                },
            },
        ];
        const [product] = await this.productModel.aggregate(pipeline);
        if (!product)
            throw new common_1.NotFoundException('Product not found');
        return product;
    }
    async findFeatured() {
        return this.productModel
            .find({ isFeatured: true, status: 'active' })
            .populate('category', 'name slug')
            .sort({ createdAt: -1 })
            .limit(12)
            .lean();
    }
    async findRelated(productId) {
        const product = await this.productModel.findById(productId).lean();
        if (!product)
            throw new common_1.NotFoundException('Product not found');
        return this.productModel.find({
            _id: { $ne: product._id },
            category: product.category,
            status: 'active',
        }).limit(8).lean();
    }
    async addReview(productId, userId, data) {
        const review = await this.reviewModel.findOneAndUpdate({ product: productId, user: userId }, { ...data, isVerifiedPurchase: false }, { upsert: true, new: true, setDefaultsOnInsert: true });
        const [stats] = await this.reviewModel.aggregate([
            { $match: { product: new mongoose_2.Types.ObjectId(productId) } },
            { $group: { _id: null, avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
        ]);
        await this.productModel.findByIdAndUpdate(productId, {
            rating: Math.round((stats?.avgRating ?? 0) * 10) / 10,
            reviewCount: stats?.count ?? 0,
        });
        return review;
    }
    async getSalesByCategory(startDate, endDate) {
        return this.productModel.aggregate([
            {
                $lookup: {
                    from: 'orders',
                    let: { productId: '$_id' },
                    pipeline: [
                        { $match: { $expr: { $in: ['$$productId', '$items.product'] } } },
                        { $match: { createdAt: { $gte: startDate, $lte: endDate }, paymentStatus: 'paid' } },
                    ],
                    as: 'orders',
                },
            },
            {
                $group: {
                    _id: '$category',
                    totalSales: { $sum: { $size: '$orders' } },
                    totalRevenue: { $sum: { $multiply: ['$price', { $size: '$orders' }] } },
                    productCount: { $sum: 1 },
                },
            },
            {
                $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' },
            },
            { $unwind: '$category' },
            { $sort: { totalRevenue: -1 } },
        ]);
    }
    async create(data) {
        return this.productModel.create(data);
    }
    async update(id, data) {
        const product = await this.productModel.findByIdAndUpdate(id, data, { new: true });
        if (!product)
            throw new common_1.NotFoundException('Product not found');
        return product;
    }
    async remove(id) {
        const result = await this.productModel.findByIdAndDelete(id);
        if (!result)
            throw new common_1.NotFoundException('Product not found');
    }
};
exports.ProductsService = ProductsService;
exports.ProductsService = ProductsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, mongoose_1.InjectModel)(product_schema_1.Product.name)),
    __param(1, (0, mongoose_1.InjectModel)(review_schema_1.Review.name)),
    __metadata("design:paramtypes", [typeof (_a = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _a : Object, typeof (_b = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _b : Object])
], ProductsService);


/***/ }),
/* 64 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ProductSchema = exports.Product = void 0;
const mongoose_1 = __webpack_require__(30);
const mongoose_2 = __webpack_require__(50);
let ProductVariant = class ProductVariant {
};
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], ProductVariant.prototype, "sku", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], ProductVariant.prototype, "size", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], ProductVariant.prototype, "color", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0 }),
    __metadata("design:type", Number)
], ProductVariant.prototype, "price", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0, default: 0 }),
    __metadata("design:type", Number)
], ProductVariant.prototype, "stock", void 0);
__decorate([
    (0, mongoose_1.Prop)([String]),
    __metadata("design:type", Array)
], ProductVariant.prototype, "images", void 0);
ProductVariant = __decorate([
    (0, mongoose_1.Schema)({ _id: false })
], ProductVariant);
const ProductVariantSchema = mongoose_1.SchemaFactory.createForClass(ProductVariant);
let Product = class Product {
};
exports.Product = Product;
__decorate([
    (0, mongoose_1.Prop)({ required: true, trim: true }),
    __metadata("design:type", String)
], Product.prototype, "name", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, unique: true, lowercase: true }),
    __metadata("design:type", String)
], Product.prototype, "slug", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], Product.prototype, "description", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], Product.prototype, "shortDescription", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0 }),
    __metadata("design:type", Number)
], Product.prototype, "price", void 0);
__decorate([
    (0, mongoose_1.Prop)({ min: 0 }),
    __metadata("design:type", Number)
], Product.prototype, "comparePrice", void 0);
__decorate([
    (0, mongoose_1.Prop)([String]),
    __metadata("design:type", Array)
], Product.prototype, "images", void 0);
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'Category', required: true }),
    __metadata("design:type", typeof (_a = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _a : Object)
], Product.prototype, "category", void 0);
__decorate([
    (0, mongoose_1.Prop)([String]),
    __metadata("design:type", Array)
], Product.prototype, "tags", void 0);
__decorate([
    (0, mongoose_1.Prop)([ProductVariantSchema]),
    __metadata("design:type", Array)
], Product.prototype, "variants", void 0);
__decorate([
    (0, mongoose_1.Prop)({ enum: ['active', 'inactive', 'out_of_stock', 'discontinued'], default: 'active' }),
    __metadata("design:type", String)
], Product.prototype, "status", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0, default: 0 }),
    __metadata("design:type", Number)
], Product.prototype, "stock", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, unique: true }),
    __metadata("design:type", String)
], Product.prototype, "sku", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], Product.prototype, "brand", void 0);
__decorate([
    (0, mongoose_1.Prop)({ min: 0, max: 5, default: 0 }),
    __metadata("design:type", Number)
], Product.prototype, "rating", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0 }),
    __metadata("design:type", Number)
], Product.prototype, "reviewCount", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: false }),
    __metadata("design:type", Boolean)
], Product.prototype, "isFeatured", void 0);
__decorate([
    (0, mongoose_1.Prop)({ min: 0, max: 100 }),
    __metadata("design:type", Number)
], Product.prototype, "discount", void 0);
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'User' }),
    __metadata("design:type", typeof (_b = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _b : Object)
], Product.prototype, "createdBy", void 0);
exports.Product = Product = __decorate([
    (0, mongoose_1.Schema)({ timestamps: true, toJSON: { virtuals: true, transform: (_d, r) => { delete r.__v; return r; } } })
], Product);
exports.ProductSchema = mongoose_1.SchemaFactory.createForClass(Product);
exports.ProductSchema.index({ name: 'text', description: 'text', brand: 'text', tags: 'text' });
exports.ProductSchema.index({ category: 1, status: 1 });
exports.ProductSchema.index({ price: 1 });
exports.ProductSchema.index({ rating: -1 });
exports.ProductSchema.index({ isFeatured: 1 });
exports.ProductSchema.index({ createdAt: -1 });
exports.ProductSchema.index({ slug: 1 }, { unique: true });


/***/ }),
/* 65 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ReviewSchema = exports.Review = void 0;
const mongoose_1 = __webpack_require__(30);
const mongoose_2 = __webpack_require__(50);
let Review = class Review {
};
exports.Review = Review;
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'Product', required: true, index: true }),
    __metadata("design:type", typeof (_a = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _a : Object)
], Review.prototype, "product", void 0);
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'User', required: true }),
    __metadata("design:type", typeof (_b = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _b : Object)
], Review.prototype, "user", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, trim: true }),
    __metadata("design:type", String)
], Review.prototype, "userName", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 1, max: 5 }),
    __metadata("design:type", Number)
], Review.prototype, "rating", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, minlength: 10, maxlength: 1000 }),
    __metadata("design:type", String)
], Review.prototype, "comment", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0 }),
    __metadata("design:type", Number)
], Review.prototype, "helpful", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: false }),
    __metadata("design:type", Boolean)
], Review.prototype, "isVerifiedPurchase", void 0);
exports.Review = Review = __decorate([
    (0, mongoose_1.Schema)({ timestamps: true, toJSON: { virtuals: true } })
], Review);
exports.ReviewSchema = mongoose_1.SchemaFactory.createForClass(Review);
exports.ReviewSchema.index({ product: 1, createdAt: -1 });
exports.ReviewSchema.index({ product: 1, user: 1 }, { unique: true });


/***/ }),
/* 66 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.Roles = exports.ROLES_KEY = void 0;
const common_1 = __webpack_require__(15);
exports.ROLES_KEY = 'roles';
const Roles = (...roles) => (0, common_1.SetMetadata)(exports.ROLES_KEY, roles);
exports.Roles = Roles;


/***/ }),
/* 67 */
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.Role = void 0;
exports.Role = {
    Admin: 'admin',
    Customer: 'customer',
    Vendor: 'vendor',
};


/***/ }),
/* 68 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.RolesGuard = void 0;
const common_1 = __webpack_require__(15);
const core_1 = __webpack_require__(26);
const roles_decorator_1 = __webpack_require__(66);
let RolesGuard = class RolesGuard {
    constructor(reflector) {
        this.reflector = reflector;
    }
    canActivate(context) {
        const requiredRoles = this.reflector.getAllAndOverride(roles_decorator_1.ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!requiredRoles?.length)
            return true;
        const { user } = context.switchToHttp().getRequest();
        if (!user || !requiredRoles.includes(user.role)) {
            throw new common_1.ForbiddenException('Insufficient permissions');
        }
        return true;
    }
};
exports.RolesGuard = RolesGuard;
exports.RolesGuard = RolesGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeof (_a = typeof core_1.Reflector !== "undefined" && core_1.Reflector) === "function" ? _a : Object])
], RolesGuard);


/***/ }),
/* 69 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.CurrentUser = void 0;
const common_1 = __webpack_require__(15);
exports.CurrentUser = (0, common_1.createParamDecorator)((data, ctx) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    return data ? user?.[data] : user;
});


/***/ }),
/* 70 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ParseObjectIdPipe = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(50);
let ParseObjectIdPipe = class ParseObjectIdPipe {
    transform(value) {
        if (!mongoose_1.Types.ObjectId.isValid(value)) {
            throw new common_1.BadRequestException(`Invalid ID format: ${value}`);
        }
        return value;
    }
};
exports.ParseObjectIdPipe = ParseObjectIdPipe;
exports.ParseObjectIdPipe = ParseObjectIdPipe = __decorate([
    (0, common_1.Injectable)()
], ParseObjectIdPipe);


/***/ }),
/* 71 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.OrdersModule = void 0;
const common_1 = __webpack_require__(15);
const orders_controller_1 = __webpack_require__(72);
let OrdersModule = class OrdersModule {
};
exports.OrdersModule = OrdersModule;
exports.OrdersModule = OrdersModule = __decorate([
    (0, common_1.Module)({
        controllers: [orders_controller_1.OrdersController],
    })
], OrdersModule);


/***/ }),
/* 72 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.OrdersController = void 0;
const common_1 = __webpack_require__(15);
const microservices_1 = __webpack_require__(16);
const current_user_decorator_1 = __webpack_require__(69);
const parse_object_id_pipe_1 = __webpack_require__(70);
const observability_1 = __webpack_require__(2);
const contracts_1 = __webpack_require__(35);
let OrdersController = class OrdersController {
    constructor(ordersClient) {
        this.ordersClient = ordersClient;
    }
    checkout(user, body) {
        const payload = {
            user,
            shippingAddress: body.shippingAddress,
            paymentMethod: body.paymentMethod,
            paymentIntentId: body.paymentIntentId,
            couponCode: body.couponCode,
            notes: body.notes,
        };
        return this.ordersClient.send(contracts_1.ORDERS_PATTERNS.CHECKOUT, payload).pipe((0, observability_1.rpcCall)());
    }
    getMyOrders(userId, page, limit) {
        const payload = { userId, page, limit };
        return this.ordersClient.send(contracts_1.ORDERS_PATTERNS.FIND_MY, payload).pipe((0, observability_1.rpcCall)());
    }
    findOne(id, userId, role) {
        const payload = { orderId: id, userId, role };
        return this.ordersClient.send(contracts_1.ORDERS_PATTERNS.FIND_ONE, payload).pipe((0, observability_1.rpcCall)());
    }
    cancel(id, userId) {
        const payload = { orderId: id, userId };
        return this.ordersClient.send(contracts_1.ORDERS_PATTERNS.CANCEL, payload).pipe((0, observability_1.rpcCall)());
    }
};
exports.OrdersController = OrdersController;
__decorate([
    (0, common_1.Post)('checkout'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_b = typeof contracts_1.AuthUser !== "undefined" && contracts_1.AuthUser) === "function" ? _b : Object, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "checkout", null);
__decorate([
    (0, common_1.Get)('my-orders'),
    __param(0, (0, current_user_decorator_1.CurrentUser)('sub')),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Number, Number]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "getMyOrders", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id', parse_object_id_pipe_1.ParseObjectIdPipe)),
    __param(1, (0, current_user_decorator_1.CurrentUser)('sub')),
    __param(2, (0, current_user_decorator_1.CurrentUser)('role')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "findOne", null);
__decorate([
    (0, common_1.Patch)(':id/cancel'),
    __param(0, (0, common_1.Param)('id', parse_object_id_pipe_1.ParseObjectIdPipe)),
    __param(1, (0, current_user_decorator_1.CurrentUser)('sub')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "cancel", null);
exports.OrdersController = OrdersController = __decorate([
    (0, common_1.Controller)('orders'),
    __param(0, (0, common_1.Inject)(contracts_1.CLIENTS.ORDERS)),
    __metadata("design:paramtypes", [typeof (_a = typeof microservices_1.ClientProxy !== "undefined" && microservices_1.ClientProxy) === "function" ? _a : Object])
], OrdersController);


/***/ }),
/* 73 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.CartModule = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(30);
const cart_controller_1 = __webpack_require__(74);
const cart_service_1 = __webpack_require__(75);
const cart_schema_1 = __webpack_require__(76);
const product_schema_1 = __webpack_require__(64);
let CartModule = class CartModule {
};
exports.CartModule = CartModule;
exports.CartModule = CartModule = __decorate([
    (0, common_1.Module)({
        imports: [
            mongoose_1.MongooseModule.forFeature([
                { name: cart_schema_1.Cart.name, schema: cart_schema_1.CartSchema },
                { name: product_schema_1.Product.name, schema: product_schema_1.ProductSchema },
            ]),
        ],
        controllers: [cart_controller_1.CartController],
        providers: [cart_service_1.CartService],
    })
], CartModule);


/***/ }),
/* 74 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.CartController = void 0;
const common_1 = __webpack_require__(15);
const cart_service_1 = __webpack_require__(75);
const current_user_decorator_1 = __webpack_require__(69);
let CartController = class CartController {
    constructor(cartService) {
        this.cartService = cartService;
    }
    getCart(userId) {
        return this.cartService.getCart(userId);
    }
    addItem(userId, body) {
        return this.cartService.addItem(userId, body.productId, body.quantity, body.variantSku);
    }
    updateItem(userId, itemId, quantity) {
        return this.cartService.updateItem(userId, itemId, quantity);
    }
    removeItem(userId, itemId) {
        return this.cartService.removeItem(userId, itemId);
    }
    applyCoupon(userId, code) {
        return this.cartService.applyCoupon(userId, code);
    }
    clearCart(userId) {
        return this.cartService.clearCart(userId);
    }
};
exports.CartController = CartController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, current_user_decorator_1.CurrentUser)('sub')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], CartController.prototype, "getCart", null);
__decorate([
    (0, common_1.Post)('items'),
    __param(0, (0, current_user_decorator_1.CurrentUser)('sub')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], CartController.prototype, "addItem", null);
__decorate([
    (0, common_1.Patch)('items/:itemId'),
    __param(0, (0, current_user_decorator_1.CurrentUser)('sub')),
    __param(1, (0, common_1.Param)('itemId')),
    __param(2, (0, common_1.Body)('quantity')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Number]),
    __metadata("design:returntype", void 0)
], CartController.prototype, "updateItem", null);
__decorate([
    (0, common_1.Delete)('items/:itemId'),
    __param(0, (0, current_user_decorator_1.CurrentUser)('sub')),
    __param(1, (0, common_1.Param)('itemId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], CartController.prototype, "removeItem", null);
__decorate([
    (0, common_1.Post)('coupon'),
    __param(0, (0, current_user_decorator_1.CurrentUser)('sub')),
    __param(1, (0, common_1.Body)('code')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], CartController.prototype, "applyCoupon", null);
__decorate([
    (0, common_1.Delete)(),
    __param(0, (0, current_user_decorator_1.CurrentUser)('sub')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], CartController.prototype, "clearCart", null);
exports.CartController = CartController = __decorate([
    (0, common_1.Controller)('cart'),
    __metadata("design:paramtypes", [typeof (_a = typeof cart_service_1.CartService !== "undefined" && cart_service_1.CartService) === "function" ? _a : Object])
], CartController);


/***/ }),
/* 75 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.CartService = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(30);
const mongoose_2 = __webpack_require__(50);
const cart_schema_1 = __webpack_require__(76);
const product_schema_1 = __webpack_require__(64);
const TAX_RATE = 0.08;
const FREE_SHIPPING_THRESHOLD = 100;
const SHIPPING_COST = 9.99;
let CartService = class CartService {
    constructor(cartModel, productModel) {
        this.cartModel = cartModel;
        this.productModel = productModel;
    }
    async getCart(userId) {
        const cart = await this.cartModel.findOne({ userId }).populate('items.product');
        if (!cart) {
            return this.cartModel.create({ userId, items: [] });
        }
        return cart;
    }
    async addItem(userId, productId, quantity, variantSku) {
        const product = await this.productModel.findById(productId);
        if (!product)
            throw new common_1.NotFoundException('Product not found');
        if (product.stock < quantity)
            throw new common_1.BadRequestException('Insufficient stock');
        let cart = await this.cartModel.findOne({ userId });
        if (!cart)
            cart = new this.cartModel({ userId, items: [] });
        const existingIndex = cart.items.findIndex((i) => i.product.toString() === productId && (!variantSku || i.variantSku === variantSku));
        if (existingIndex > -1) {
            cart.items[existingIndex].quantity += quantity;
            cart.items[existingIndex].subtotal = product.price * cart.items[existingIndex].quantity;
        }
        else {
            cart.items.push({
                product: new mongoose_2.Types.ObjectId(productId),
                variantSku,
                quantity,
                price: product.price,
                subtotal: product.price * quantity,
            });
        }
        this.recalculateTotals(cart);
        await cart.save();
        return cart.populate('items.product');
    }
    async updateItem(userId, itemId, quantity) {
        const cart = await this.cartModel.findOne({ userId });
        if (!cart)
            throw new common_1.NotFoundException('Cart not found');
        const item = cart.items.find((i) => i._id?.toString() === itemId);
        if (!item)
            throw new common_1.NotFoundException('Item not found in cart');
        item.quantity = quantity;
        item.subtotal = item.price * quantity;
        this.recalculateTotals(cart);
        await cart.save();
        return cart.populate('items.product');
    }
    async removeItem(userId, itemId) {
        const cart = await this.cartModel.findOne({ userId });
        if (!cart)
            throw new common_1.NotFoundException('Cart not found');
        cart.items = cart.items.filter((i) => i._id?.toString() !== itemId);
        this.recalculateTotals(cart);
        await cart.save();
        return cart.populate('items.product');
    }
    async applyCoupon(userId, code) {
        const discounts = { SAVE10: 10, SAVE20: 20, WELCOME15: 15 };
        const pct = discounts[code.toUpperCase()];
        if (!pct)
            throw new common_1.BadRequestException('Invalid coupon code');
        const cart = await this.cartModel.findOne({ userId });
        if (!cart)
            throw new common_1.NotFoundException('Cart not found');
        cart.couponCode = code.toUpperCase();
        cart.discount = Math.round(cart.subtotal * (pct / 100) * 100) / 100;
        this.recalculateTotals(cart);
        await cart.save();
        return cart.populate('items.product');
    }
    async clearCart(userId) {
        await this.cartModel.findOneAndDelete({ userId });
    }
    recalculateTotals(cart) {
        const subtotal = cart.items.reduce((sum, item) => sum + item.subtotal, 0);
        const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_COST;
        const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
        const total = Math.round((subtotal - cart.discount + tax + shipping) * 100) / 100;
        cart.subtotal = subtotal;
        cart.tax = tax;
        cart.shipping = shipping;
        cart.total = total;
    }
};
exports.CartService = CartService;
exports.CartService = CartService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, mongoose_1.InjectModel)(cart_schema_1.Cart.name)),
    __param(1, (0, mongoose_1.InjectModel)(product_schema_1.Product.name)),
    __metadata("design:paramtypes", [typeof (_a = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _a : Object, typeof (_b = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _b : Object])
], CartService);


/***/ }),
/* 76 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a, _b, _c;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.CartSchema = exports.Cart = void 0;
const mongoose_1 = __webpack_require__(30);
const mongoose_2 = __webpack_require__(50);
let CartItem = class CartItem {
};
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'Product', required: true }),
    __metadata("design:type", typeof (_a = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _a : Object)
], CartItem.prototype, "product", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], CartItem.prototype, "variantSku", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 1 }),
    __metadata("design:type", Number)
], CartItem.prototype, "quantity", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0 }),
    __metadata("design:type", Number)
], CartItem.prototype, "price", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0 }),
    __metadata("design:type", Number)
], CartItem.prototype, "subtotal", void 0);
CartItem = __decorate([
    (0, mongoose_1.Schema)({ _id: false })
], CartItem);
let Cart = class Cart {
};
exports.Cart = Cart;
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'User', required: true, unique: true }),
    __metadata("design:type", typeof (_b = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _b : Object)
], Cart.prototype, "userId", void 0);
__decorate([
    (0, mongoose_1.Prop)([mongoose_1.SchemaFactory.createForClass(CartItem)]),
    __metadata("design:type", Array)
], Cart.prototype, "items", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0 }),
    __metadata("design:type", Number)
], Cart.prototype, "subtotal", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0 }),
    __metadata("design:type", Number)
], Cart.prototype, "discount", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0 }),
    __metadata("design:type", Number)
], Cart.prototype, "tax", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0 }),
    __metadata("design:type", Number)
], Cart.prototype, "shipping", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0 }),
    __metadata("design:type", Number)
], Cart.prototype, "total", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], Cart.prototype, "couponCode", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: () => new Date(Date.now() + 30 * 24 * 3600 * 1000) }),
    __metadata("design:type", typeof (_c = typeof Date !== "undefined" && Date) === "function" ? _c : Object)
], Cart.prototype, "expiresAt", void 0);
exports.Cart = Cart = __decorate([
    (0, mongoose_1.Schema)({ timestamps: true, toJSON: { virtuals: true } })
], Cart);
exports.CartSchema = mongoose_1.SchemaFactory.createForClass(Cart);
exports.CartSchema.index({ userId: 1 }, { unique: true });
exports.CartSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });


/***/ }),
/* 77 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ChatModule = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(30);
const jwt_1 = __webpack_require__(44);
const chat_gateway_1 = __webpack_require__(78);
const chat_service_1 = __webpack_require__(83);
const chat_schema_1 = __webpack_require__(84);
const users_module_1 = __webpack_require__(60);
let ChatModule = class ChatModule {
};
exports.ChatModule = ChatModule;
exports.ChatModule = ChatModule = __decorate([
    (0, common_1.Module)({
        imports: [
            mongoose_1.MongooseModule.forFeature([
                { name: chat_schema_1.Conversation.name, schema: chat_schema_1.ConversationSchema },
                { name: chat_schema_1.Message.name, schema: chat_schema_1.MessageSchema },
            ]),
            jwt_1.JwtModule.register({}),
            users_module_1.UsersModule,
        ],
        providers: [chat_gateway_1.ChatGateway, chat_service_1.ChatService],
        exports: [chat_service_1.ChatService],
    })
], ChatModule);


/***/ }),
/* 78 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var ChatGateway_1;
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ChatGateway = void 0;
const websockets_1 = __webpack_require__(79);
const common_1 = __webpack_require__(15);
const socket_io_1 = __webpack_require__(80);
const ws_auth_guard_1 = __webpack_require__(81);
const ws_exception_filter_1 = __webpack_require__(82);
const common_2 = __webpack_require__(15);
const chat_service_1 = __webpack_require__(83);
let ChatGateway = ChatGateway_1 = class ChatGateway {
    constructor(chatService) {
        this.chatService = chatService;
        this.logger = new common_1.Logger(ChatGateway_1.name);
        this.onlineUsers = new Map();
    }
    async handleConnection(client) {
        try {
            const user = await this.chatService.validateSocketToken(client.handshake.auth?.token);
            client.user = user;
            this.onlineUsers.set(user.sub, client.id);
            const convIds = await this.chatService.getUserConversationIds(user.sub);
            convIds.forEach(id => client.join(id));
            const unreadCount = await this.chatService.getUnreadCount(user.sub);
            client.emit('unread:count', unreadCount);
            this.logger.log(`Client connected: userId=${user.sub}`);
        }
        catch {
            client.disconnect();
        }
    }
    async handleDisconnect(client) {
        if (client.user?.sub) {
            this.onlineUsers.delete(client.user.sub);
            this.logger.log(`Client disconnected: userId=${client.user.sub}`);
        }
    }
    async onApplicationShutdown(signal) {
        if (!this.server)
            return;
        this.logger.log(`Shutdown (${signal ?? 'unknown'}) — notifying ${this.onlineUsers.size} client(s)`);
        this.server.emit('server:shutdown', { reason: signal ?? 'restart' });
        await new Promise(resolve => this.server.close(() => resolve()));
        this.onlineUsers.clear();
    }
    async createConversation(client, data) {
        const conversation = await this.chatService.createConversation(client.user.sub, data.subject);
        client.join(conversation._id.toString());
        this.server.to('support-room').emit('conversation:updated', conversation);
        return conversation;
    }
    async joinConversation(client, data) {
        client.join(data.conversationId);
        const messages = await this.chatService.getMessages(data.conversationId, 50);
        client.emit('messages:history', messages);
    }
    leaveConversation(client, data) {
        client.leave(data.conversationId);
    }
    async sendMessage(client, data) {
        const message = await this.chatService.saveMessage({
            conversationId: data.conversationId,
            senderId: client.user.sub,
            senderName: client.user.firstName ?? client.user.email,
            content: data.content,
            type: data.type ?? 'text',
        });
        this.server.to(data.conversationId).emit('message:new', message);
        await this.chatService.updateConversationLastMessage(data.conversationId, message._id.toString());
        const offlineParticipants = await this.chatService.getOfflineParticipants(data.conversationId, this.onlineUsers);
        for (const participant of offlineParticipants) {
            this.chatService.notifyOfflineUser(participant, message, client.user.firstName ?? 'Support');
        }
    }
    async markRead(client, data) {
        await this.chatService.markMessagesRead(data.conversationId, client.user.sub);
        const unreadCount = await this.chatService.getUnreadCount(client.user.sub);
        client.emit('unread:count', unreadCount);
    }
    handleTyping(client, data) {
        client.to(data.conversationId).emit('typing', {
            conversationId: data.conversationId,
            userId: client.user.sub,
            userName: client.user.firstName ?? client.user.email,
            isTyping: data.isTyping,
        });
    }
};
exports.ChatGateway = ChatGateway;
__decorate([
    (0, websockets_1.WebSocketServer)(),
    __metadata("design:type", typeof (_b = typeof socket_io_1.Server !== "undefined" && socket_io_1.Server) === "function" ? _b : Object)
], ChatGateway.prototype, "server", void 0);
__decorate([
    (0, common_1.UseGuards)(ws_auth_guard_1.WsAuthGuard),
    (0, websockets_1.SubscribeMessage)('conversation:create'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ChatGateway.prototype, "createConversation", null);
__decorate([
    (0, common_1.UseGuards)(ws_auth_guard_1.WsAuthGuard),
    (0, websockets_1.SubscribeMessage)('conversation:join'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ChatGateway.prototype, "joinConversation", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('conversation:leave'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ChatGateway.prototype, "leaveConversation", null);
__decorate([
    (0, common_1.UseGuards)(ws_auth_guard_1.WsAuthGuard),
    (0, websockets_1.SubscribeMessage)('message:send'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ChatGateway.prototype, "sendMessage", null);
__decorate([
    (0, common_1.UseGuards)(ws_auth_guard_1.WsAuthGuard),
    (0, websockets_1.SubscribeMessage)('message:read'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ChatGateway.prototype, "markRead", null);
__decorate([
    (0, common_1.UseGuards)(ws_auth_guard_1.WsAuthGuard),
    (0, websockets_1.SubscribeMessage)('typing'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ChatGateway.prototype, "handleTyping", null);
exports.ChatGateway = ChatGateway = ChatGateway_1 = __decorate([
    (0, websockets_1.WebSocketGateway)({
        cors: { origin: process.env.FRONTEND_URL ?? 'http://localhost:4200', credentials: true },
        namespace: '/',
    }),
    (0, common_2.UseFilters)(ws_exception_filter_1.WsExceptionFilter),
    __metadata("design:paramtypes", [typeof (_a = typeof chat_service_1.ChatService !== "undefined" && chat_service_1.ChatService) === "function" ? _a : Object])
], ChatGateway);


/***/ }),
/* 79 */
/***/ ((module) => {

module.exports = require("@nestjs/websockets");

/***/ }),
/* 80 */
/***/ ((module) => {

module.exports = require("socket.io");

/***/ }),
/* 81 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.WsAuthGuard = void 0;
const common_1 = __webpack_require__(15);
const jwt_1 = __webpack_require__(44);
const websockets_1 = __webpack_require__(79);
const config_1 = __webpack_require__(24);
let WsAuthGuard = class WsAuthGuard {
    constructor(jwtService, configService) {
        this.jwtService = jwtService;
        this.configService = configService;
    }
    canActivate(context) {
        const client = context.switchToWs().getClient();
        const token = client.handshake?.auth?.token;
        if (!token)
            throw new websockets_1.WsException('Unauthorized');
        try {
            const payload = this.jwtService.verify(token, {
                secret: this.configService.get('jwt.secret'),
            });
            client.user = payload;
            return true;
        }
        catch {
            throw new websockets_1.WsException('Invalid token');
        }
    }
};
exports.WsAuthGuard = WsAuthGuard;
exports.WsAuthGuard = WsAuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeof (_a = typeof jwt_1.JwtService !== "undefined" && jwt_1.JwtService) === "function" ? _a : Object, typeof (_b = typeof config_1.ConfigService !== "undefined" && config_1.ConfigService) === "function" ? _b : Object])
], WsAuthGuard);


/***/ }),
/* 82 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.WsExceptionFilter = void 0;
const common_1 = __webpack_require__(15);
const websockets_1 = __webpack_require__(79);
let WsExceptionFilter = class WsExceptionFilter extends websockets_1.BaseWsExceptionFilter {
    catch(exception, host) {
        const client = host.switchToWs().getClient();
        client.emit('exception', { message: exception.getError() });
    }
};
exports.WsExceptionFilter = WsExceptionFilter;
exports.WsExceptionFilter = WsExceptionFilter = __decorate([
    (0, common_1.Catch)(websockets_1.WsException)
], WsExceptionFilter);


/***/ }),
/* 83 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a, _b, _c, _d, _e, _f;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ChatService = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(30);
const mongoose_2 = __webpack_require__(50);
const jwt_1 = __webpack_require__(44);
const config_1 = __webpack_require__(24);
const microservices_1 = __webpack_require__(16);
const chat_schema_1 = __webpack_require__(84);
const chat_schema_2 = __webpack_require__(84);
const user_repository_1 = __webpack_require__(49);
const contracts_1 = __webpack_require__(35);
let ChatService = class ChatService {
    constructor(convModel, messageModel, users, jwtService, configService, mailClient) {
        this.convModel = convModel;
        this.messageModel = messageModel;
        this.users = users;
        this.jwtService = jwtService;
        this.configService = configService;
        this.mailClient = mailClient;
    }
    async validateSocketToken(token) {
        if (!token)
            throw new common_1.UnauthorizedException();
        try {
            return this.jwtService.verify(token, { secret: this.configService.get('jwt.secret') });
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid socket token');
        }
    }
    async createConversation(userId, subject) {
        const user = await this.users.findByIdLean(userId);
        if (!user)
            throw new common_1.UnauthorizedException();
        const conversation = await this.convModel.create({
            participants: [{ userId, name: `${user.firstName} ${user.lastName}`, role: user.role }],
            subject: subject ?? 'General Support',
            status: 'open',
        });
        return conversation;
    }
    async getMessages(conversationId, limit = 50) {
        return this.messageModel
            .find({ conversationId: new mongoose_2.Types.ObjectId(conversationId) })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();
    }
    async saveMessage(data) {
        const message = await this.messageModel.create({
            conversationId: new mongoose_2.Types.ObjectId(data.conversationId),
            senderId: new mongoose_2.Types.ObjectId(data.senderId),
            senderName: data.senderName,
            content: data.content,
            type: data.type,
        });
        await this.convModel.findByIdAndUpdate(data.conversationId, {
            $inc: { unreadCount: 1 },
            updatedAt: new Date(),
        });
        return message;
    }
    async updateConversationLastMessage(conversationId, messageId) {
        await this.convModel.findByIdAndUpdate(conversationId, {
            lastMessage: new mongoose_2.Types.ObjectId(messageId),
        });
    }
    async markMessagesRead(conversationId, userId) {
        await this.messageModel.updateMany({ conversationId: new mongoose_2.Types.ObjectId(conversationId), senderId: { $ne: new mongoose_2.Types.ObjectId(userId) }, isRead: false }, { isRead: true, readAt: new Date() });
        await this.convModel.findByIdAndUpdate(conversationId, { unreadCount: 0 });
    }
    async getUnreadCount(userId) {
        const [result] = await this.messageModel.aggregate([
            { $match: { senderId: { $ne: new mongoose_2.Types.ObjectId(userId) }, isRead: false } },
            { $count: 'total' },
        ]);
        return result?.total ?? 0;
    }
    async getUserConversationIds(userId) {
        const convs = await this.convModel.find({ 'participants.userId': new mongoose_2.Types.ObjectId(userId) }, { _id: 1 }).lean();
        return convs.map(c => c._id.toString());
    }
    async getOfflineParticipants(conversationId, onlineUsers) {
        const conv = await this.convModel.findById(conversationId).lean();
        if (!conv)
            return [];
        const offlineIds = conv.participants
            .map((p) => p.userId.toString())
            .filter((id) => !onlineUsers.has(id));
        return this.users.findManyByIdsLean(offlineIds);
    }
    async notifyOfflineUser(user, message, senderName) {
        this.mailClient.emit(contracts_1.MAIL_EVENTS.CHAT_NOTIFICATION, {
            email: user.email,
            firstName: user.firstName,
            senderName,
            message: message.content,
        }).subscribe({ error: () => { } });
    }
};
exports.ChatService = ChatService;
exports.ChatService = ChatService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, mongoose_1.InjectModel)(chat_schema_1.Conversation.name)),
    __param(1, (0, mongoose_1.InjectModel)(chat_schema_2.Message.name)),
    __param(5, (0, common_1.Inject)(contracts_1.CLIENTS.MAIL)),
    __metadata("design:paramtypes", [typeof (_a = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _a : Object, typeof (_b = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _b : Object, typeof (_c = typeof user_repository_1.UserRepository !== "undefined" && user_repository_1.UserRepository) === "function" ? _c : Object, typeof (_d = typeof jwt_1.JwtService !== "undefined" && jwt_1.JwtService) === "function" ? _d : Object, typeof (_e = typeof config_1.ConfigService !== "undefined" && config_1.ConfigService) === "function" ? _e : Object, typeof (_f = typeof microservices_1.ClientProxy !== "undefined" && microservices_1.ClientProxy) === "function" ? _f : Object])
], ChatService);


/***/ }),
/* 84 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a, _b, _c, _d, _e, _f;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.MessageSchema = exports.Message = exports.ConversationSchema = exports.Conversation = void 0;
const mongoose_1 = __webpack_require__(30);
const mongoose_2 = __webpack_require__(50);
let ChatParticipant = class ChatParticipant {
};
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'User', required: true }),
    __metadata("design:type", typeof (_a = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _a : Object)
], ChatParticipant.prototype, "userId", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], ChatParticipant.prototype, "name", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], ChatParticipant.prototype, "avatar", void 0);
__decorate([
    (0, mongoose_1.Prop)({ enum: ['customer', 'support', 'admin'], default: 'customer' }),
    __metadata("design:type", String)
], ChatParticipant.prototype, "role", void 0);
ChatParticipant = __decorate([
    (0, mongoose_1.Schema)({ _id: false })
], ChatParticipant);
let Conversation = class Conversation {
};
exports.Conversation = Conversation;
__decorate([
    (0, mongoose_1.Prop)([mongoose_1.SchemaFactory.createForClass(ChatParticipant)]),
    __metadata("design:type", Array)
], Conversation.prototype, "participants", void 0);
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'Message' }),
    __metadata("design:type", typeof (_b = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _b : Object)
], Conversation.prototype, "lastMessage", void 0);
__decorate([
    (0, mongoose_1.Prop)({ enum: ['open', 'closed', 'pending'], default: 'open' }),
    __metadata("design:type", String)
], Conversation.prototype, "status", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], Conversation.prototype, "subject", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0 }),
    __metadata("design:type", Number)
], Conversation.prototype, "unreadCount", void 0);
exports.Conversation = Conversation = __decorate([
    (0, mongoose_1.Schema)({ timestamps: true, toJSON: { virtuals: true } })
], Conversation);
exports.ConversationSchema = mongoose_1.SchemaFactory.createForClass(Conversation);
exports.ConversationSchema.index({ 'participants.userId': 1 });
exports.ConversationSchema.index({ status: 1 });
exports.ConversationSchema.index({ updatedAt: -1 });
let Message = class Message {
};
exports.Message = Message;
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'Conversation', required: true, index: true }),
    __metadata("design:type", typeof (_c = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _c : Object)
], Message.prototype, "conversationId", void 0);
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'User', required: true }),
    __metadata("design:type", typeof (_d = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _d : Object)
], Message.prototype, "senderId", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], Message.prototype, "senderName", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], Message.prototype, "senderAvatar", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], Message.prototype, "content", void 0);
__decorate([
    (0, mongoose_1.Prop)({ enum: ['text', 'image', 'file', 'product', 'order', 'system'], default: 'text' }),
    __metadata("design:type", String)
], Message.prototype, "type", void 0);
__decorate([
    (0, mongoose_1.Prop)({ type: Object }),
    __metadata("design:type", typeof (_e = typeof Record !== "undefined" && Record) === "function" ? _e : Object)
], Message.prototype, "metadata", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: false }),
    __metadata("design:type", Boolean)
], Message.prototype, "isRead", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", typeof (_f = typeof Date !== "undefined" && Date) === "function" ? _f : Object)
], Message.prototype, "readAt", void 0);
exports.Message = Message = __decorate([
    (0, mongoose_1.Schema)({ timestamps: true, toJSON: { virtuals: true } })
], Message);
exports.MessageSchema = mongoose_1.SchemaFactory.createForClass(Message);
exports.MessageSchema.index({ conversationId: 1, createdAt: 1 });


/***/ }),
/* 85 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.PaymentModule = void 0;
const common_1 = __webpack_require__(15);
const payment_controller_1 = __webpack_require__(86);
let PaymentModule = class PaymentModule {
};
exports.PaymentModule = PaymentModule;
exports.PaymentModule = PaymentModule = __decorate([
    (0, common_1.Module)({
        controllers: [payment_controller_1.PaymentController],
    })
], PaymentModule);


/***/ }),
/* 86 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a, _b;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.PaymentController = void 0;
const common_1 = __webpack_require__(15);
const microservices_1 = __webpack_require__(16);
const jwt_auth_guard_1 = __webpack_require__(57);
const observability_1 = __webpack_require__(2);
const contracts_1 = __webpack_require__(35);
const Public = () => (0, common_1.SetMetadata)(jwt_auth_guard_1.IS_PUBLIC_KEY, true);
let PaymentController = class PaymentController {
    constructor(paymentsClient) {
        this.paymentsClient = paymentsClient;
    }
    createPaymentIntent(body) {
        const payload = { amount: body.amount, currency: body.currency };
        return this.paymentsClient.send(contracts_1.PAYMENTS_PATTERNS.CREATE_INTENT, payload).pipe((0, observability_1.rpcCall)());
    }
    handleWebhook(signature, req) {
        const payload = {
            payloadBase64: (req.rawBody ?? Buffer.from('')).toString('base64'),
            signature,
        };
        return this.paymentsClient.send(contracts_1.PAYMENTS_PATTERNS.HANDLE_WEBHOOK, payload).pipe((0, observability_1.rpcCall)());
    }
};
exports.PaymentController = PaymentController;
__decorate([
    (0, common_1.Post)('intent'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], PaymentController.prototype, "createPaymentIntent", null);
__decorate([
    Public(),
    (0, common_1.Post)('webhook'),
    __param(0, (0, common_1.Headers)('stripe-signature')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, typeof (_b = typeof common_1.RawBodyRequest !== "undefined" && common_1.RawBodyRequest) === "function" ? _b : Object]),
    __metadata("design:returntype", void 0)
], PaymentController.prototype, "handleWebhook", null);
exports.PaymentController = PaymentController = __decorate([
    (0, common_1.Controller)('payment'),
    __param(0, (0, common_1.Inject)(contracts_1.CLIENTS.PAYMENTS)),
    __metadata("design:paramtypes", [typeof (_a = typeof microservices_1.ClientProxy !== "undefined" && microservices_1.ClientProxy) === "function" ? _a : Object])
], PaymentController);


/***/ }),
/* 87 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.TransformInterceptor = void 0;
const common_1 = __webpack_require__(15);
const operators_1 = __webpack_require__(19);
let TransformInterceptor = class TransformInterceptor {
    intercept(context, next) {
        const statusCode = context.switchToHttp().getResponse().statusCode;
        return next.handle().pipe((0, operators_1.map)(data => ({
            data,
            message: 'Success',
            statusCode,
            timestamp: new Date().toISOString(),
        })));
    }
};
exports.TransformInterceptor = TransformInterceptor;
exports.TransformInterceptor = TransformInterceptor = __decorate([
    (0, common_1.Injectable)()
], TransformInterceptor);


/***/ }),
/* 88 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var HttpExceptionFilter_1;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.HttpExceptionFilter = void 0;
const common_1 = __webpack_require__(15);
let HttpExceptionFilter = HttpExceptionFilter_1 = class HttpExceptionFilter {
    constructor() {
        this.logger = new common_1.Logger(HttpExceptionFilter_1.name);
    }
    catch(exception, host) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse();
        const request = ctx.getRequest();
        const status = exception.getStatus();
        const exceptionResponse = exception.getResponse();
        const message = typeof exceptionResponse === 'string'
            ? exceptionResponse
            : exceptionResponse.message ?? exception.message;
        const body = {
            statusCode: status,
            message,
            error: common_1.HttpStatus[status] ?? 'Error',
            timestamp: new Date().toISOString(),
            path: request.url,
            requestId: request.requestId,
        };
        if (status >= 500) {
            this.logger.error(`${request.method} ${request.url} → ${status} req=${request.requestId}`, exception.stack);
        }
        response.status(status).json(body);
    }
};
exports.HttpExceptionFilter = HttpExceptionFilter;
exports.HttpExceptionFilter = HttpExceptionFilter = HttpExceptionFilter_1 = __decorate([
    (0, common_1.Catch)(common_1.HttpException)
], HttpExceptionFilter);


/***/ }),
/* 89 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.ConfigController = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
const common_2 = __webpack_require__(15);
const jwt_auth_guard_1 = __webpack_require__(57);
const Public = () => (0, common_2.SetMetadata)(jwt_auth_guard_1.IS_PUBLIC_KEY, true);
let ConfigController = class ConfigController {
    constructor(configService) {
        this.configService = configService;
    }
    getRuntimeConfig() {
        return {
            apiUrl: process.env.FRONTEND_API_URL ?? `http://localhost:3000/api`,
            wsUrl: process.env.FRONTEND_WS_URL ?? `ws://localhost:3000`,
            stripePublicKey: process.env.STRIPE_PUBLIC_KEY ?? '',
            features: {
                analytics: this.configService.get('nodeEnv') !== 'development',
                chat: true,
                paymentGateway: this.configService.get('nodeEnv') === 'production',
            },
            maintenanceMode: process.env.MAINTENANCE_MODE === 'true',
            appVersion: process.env.APP_VERSION ?? '1.0.0',
        };
    }
};
exports.ConfigController = ConfigController;
__decorate([
    Public(),
    (0, common_1.Get)('runtime'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ConfigController.prototype, "getRuntimeConfig", null);
exports.ConfigController = ConfigController = __decorate([
    (0, common_1.Controller)('config'),
    __metadata("design:paramtypes", [typeof (_a = typeof config_1.ConfigService !== "undefined" && config_1.ConfigService) === "function" ? _a : Object])
], ConfigController);


/***/ }),
/* 90 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var _a;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.AnalyticsController = void 0;
const common_1 = __webpack_require__(15);
const microservices_1 = __webpack_require__(16);
const roles_guard_1 = __webpack_require__(68);
const roles_decorator_1 = __webpack_require__(66);
const role_enum_1 = __webpack_require__(67);
const observability_1 = __webpack_require__(2);
const contracts_1 = __webpack_require__(35);
let AnalyticsController = class AnalyticsController {
    constructor(ordersClient) {
        this.ordersClient = ordersClient;
    }
    getDashboard() {
        return this.ordersClient.send(contracts_1.ORDERS_PATTERNS.DASHBOARD_STATS, {}).pipe((0, observability_1.rpcCall)());
    }
};
exports.AnalyticsController = AnalyticsController;
__decorate([
    (0, common_1.Get)('dashboard'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AnalyticsController.prototype, "getDashboard", null);
exports.AnalyticsController = AnalyticsController = __decorate([
    (0, common_1.Controller)('analytics'),
    (0, common_1.UseGuards)(roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(role_enum_1.Role.Admin),
    __param(0, (0, common_1.Inject)(contracts_1.CLIENTS.ORDERS)),
    __metadata("design:paramtypes", [typeof (_a = typeof microservices_1.ClientProxy !== "undefined" && microservices_1.ClientProxy) === "function" ? _a : Object])
], AnalyticsController);


/***/ })
/******/ 	]);
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId].call(module.exports, module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be isolated against other modules in the chunk.
(() => {
var exports = __webpack_exports__;

Object.defineProperty(exports, "__esModule", ({ value: true }));
__webpack_require__(1);
const core_1 = __webpack_require__(26);
const common_1 = __webpack_require__(15);
const nestjs_pino_1 = __webpack_require__(11);
const helmet_1 = __webpack_require__(27);
const compression = __webpack_require__(28);
const app_module_1 = __webpack_require__(29);
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule, {
        rawBody: true,
        bufferLogs: true,
    });
    app.useLogger(app.get(nestjs_pino_1.Logger));
    app.use((0, helmet_1.default)({
        contentSecurityPolicy: process.env.NODE_ENV === 'production',
        crossOriginEmbedderPolicy: false,
    }));
    app.enableCors({
        origin: (process.env.FRONTEND_URL ?? 'http://localhost:4200').split(','),
        credentials: true,
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'PUT', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Skip-Loading'],
    });
    app.use(compression());
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
    }));
    app.enableShutdownHooks();
    const port = process.env.PORT ?? 3000;
    await app.listen(port);
    console.log(`🚀 EcomStore API running on http://localhost:${port}/api`);
    console.log(`🌐 Environment: ${process.env.NODE_ENV ?? 'development'}`);
}
bootstrap();

})();

/******/ })()
;