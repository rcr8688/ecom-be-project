/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ([
/* 0 */,
/* 1 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
const observability_1 = __webpack_require__(2);
(0, observability_1.startTracing)('orders-service');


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
var configuration_1 = __webpack_require__(28);
Object.defineProperty(exports, "configuration", ({ enumerable: true, get: function () { return configuration_1.default; } }));
__exportStar(__webpack_require__(29), exports);
__exportStar(__webpack_require__(30), exports);
__exportStar(__webpack_require__(31), exports);
__exportStar(__webpack_require__(32), exports);
__exportStar(__webpack_require__(33), exports);


/***/ }),
/* 28 */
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
/* 29 */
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
/* 30 */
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
/* 31 */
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
/* 32 */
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
/* 33 */
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));


/***/ }),
/* 34 */
/***/ (function(__unused_webpack_module, exports, __webpack_require__) {


var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.OrdersServiceModule = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
const mongoose_1 = __webpack_require__(35);
const microservices_1 = __webpack_require__(16);
const contracts_1 = __webpack_require__(27);
const observability_1 = __webpack_require__(2);
const schemas_1 = __webpack_require__(36);
const orders_controller_1 = __webpack_require__(41);
const orders_service_1 = __webpack_require__(42);
let OrdersServiceModule = class OrdersServiceModule {
};
exports.OrdersServiceModule = OrdersServiceModule;
exports.OrdersServiceModule = OrdersServiceModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
                load: [contracts_1.configuration],
                envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
            }),
            (0, observability_1.buildLoggerModule)('orders-service'),
            observability_1.ObservabilityHealthModule.forService({ serviceName: 'orders-service', checkMongo: true }),
            mongoose_1.MongooseModule.forRootAsync({
                inject: [config_1.ConfigService],
                useFactory: (config) => ({
                    uri: config.get('database.uri'),
                    ...config.get('database.options'),
                }),
            }),
            mongoose_1.MongooseModule.forFeature([
                { name: schemas_1.Order.name, schema: schemas_1.OrderSchema },
                { name: schemas_1.Cart.name, schema: schemas_1.CartSchema },
                { name: schemas_1.Product.name, schema: schemas_1.ProductSchema },
            ]),
            microservices_1.ClientsModule.registerAsync([
                {
                    name: contracts_1.CLIENTS.MAIL,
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
        controllers: [orders_controller_1.OrdersController],
        providers: [orders_service_1.OrdersService],
    })
], OrdersServiceModule);


/***/ }),
/* 35 */
/***/ ((module) => {

module.exports = require("@nestjs/mongoose");

/***/ }),
/* 36 */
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
__exportStar(__webpack_require__(37), exports);
__exportStar(__webpack_require__(39), exports);
__exportStar(__webpack_require__(40), exports);


/***/ }),
/* 37 */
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
exports.OrderSchema = exports.Order = void 0;
const mongoose_1 = __webpack_require__(35);
const mongoose_2 = __webpack_require__(38);
let ShippingAddress = class ShippingAddress {
};
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], ShippingAddress.prototype, "fullName", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], ShippingAddress.prototype, "phone", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], ShippingAddress.prototype, "addressLine1", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], ShippingAddress.prototype, "addressLine2", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], ShippingAddress.prototype, "city", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], ShippingAddress.prototype, "state", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true }),
    __metadata("design:type", String)
], ShippingAddress.prototype, "postalCode", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, default: 'US' }),
    __metadata("design:type", String)
], ShippingAddress.prototype, "country", void 0);
ShippingAddress = __decorate([
    (0, mongoose_1.Schema)({ _id: false })
], ShippingAddress);
let OrderItem = class OrderItem {
};
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'Product', required: true }),
    __metadata("design:type", typeof (_a = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _a : Object)
], OrderItem.prototype, "product", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], OrderItem.prototype, "variantSku", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 1 }),
    __metadata("design:type", Number)
], OrderItem.prototype, "quantity", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0 }),
    __metadata("design:type", Number)
], OrderItem.prototype, "price", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0 }),
    __metadata("design:type", Number)
], OrderItem.prototype, "subtotal", void 0);
OrderItem = __decorate([
    (0, mongoose_1.Schema)({ _id: false })
], OrderItem);
let TrackingInfo = class TrackingInfo {
};
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], TrackingInfo.prototype, "carrier", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], TrackingInfo.prototype, "number", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], TrackingInfo.prototype, "url", void 0);
TrackingInfo = __decorate([
    (0, mongoose_1.Schema)({ _id: false })
], TrackingInfo);
let Order = class Order {
};
exports.Order = Order;
__decorate([
    (0, mongoose_1.Prop)({ required: true, unique: true }),
    __metadata("design:type", String)
], Order.prototype, "orderNumber", void 0);
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_2.Types.ObjectId, ref: 'User', required: true }),
    __metadata("design:type", typeof (_b = typeof mongoose_2.Types !== "undefined" && mongoose_2.Types.ObjectId) === "function" ? _b : Object)
], Order.prototype, "user", void 0);
__decorate([
    (0, mongoose_1.Prop)([mongoose_1.SchemaFactory.createForClass(OrderItem)]),
    __metadata("design:type", Array)
], Order.prototype, "items", void 0);
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_1.SchemaFactory.createForClass(ShippingAddress), required: true }),
    __metadata("design:type", ShippingAddress)
], Order.prototype, "shippingAddress", void 0);
__decorate([
    (0, mongoose_1.Prop)({ enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'], default: 'pending' }),
    __metadata("design:type", String)
], Order.prototype, "status", void 0);
__decorate([
    (0, mongoose_1.Prop)({ enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' }),
    __metadata("design:type", String)
], Order.prototype, "paymentStatus", void 0);
__decorate([
    (0, mongoose_1.Prop)({ enum: ['card', 'paypal', 'bank_transfer', 'cod'], required: true }),
    __metadata("design:type", String)
], Order.prototype, "paymentMethod", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], Order.prototype, "paymentIntentId", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0 }),
    __metadata("design:type", Number)
], Order.prototype, "subtotal", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0, min: 0 }),
    __metadata("design:type", Number)
], Order.prototype, "discount", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0, min: 0 }),
    __metadata("design:type", Number)
], Order.prototype, "tax", void 0);
__decorate([
    (0, mongoose_1.Prop)({ default: 0, min: 0 }),
    __metadata("design:type", Number)
], Order.prototype, "shipping", void 0);
__decorate([
    (0, mongoose_1.Prop)({ required: true, min: 0 }),
    __metadata("design:type", Number)
], Order.prototype, "total", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], Order.prototype, "couponCode", void 0);
__decorate([
    (0, mongoose_1.Prop)(),
    __metadata("design:type", String)
], Order.prototype, "notes", void 0);
__decorate([
    (0, mongoose_1.Prop)({ type: mongoose_1.SchemaFactory.createForClass(TrackingInfo) }),
    __metadata("design:type", TrackingInfo)
], Order.prototype, "tracking", void 0);
exports.Order = Order = __decorate([
    (0, mongoose_1.Schema)({ timestamps: true, toJSON: { virtuals: true, transform: (_d, r) => { delete r.__v; return r; } } })
], Order);
exports.OrderSchema = mongoose_1.SchemaFactory.createForClass(Order);
exports.OrderSchema.index({ user: 1, createdAt: -1 });
exports.OrderSchema.index({ orderNumber: 1 }, { unique: true });
exports.OrderSchema.index({ status: 1 });
exports.OrderSchema.index({ paymentStatus: 1 });
exports.OrderSchema.index({ createdAt: -1 });
exports.OrderSchema.pre('save', function (next) {
    if (this.isNew) {
        const timestamp = Date.now().toString(36).toUpperCase();
        const random = Math.random().toString(36).substring(2, 6).toUpperCase();
        this.orderNumber = `ORD-${timestamp}-${random}`;
    }
    next();
});


/***/ }),
/* 38 */
/***/ ((module) => {

module.exports = require("mongoose");

/***/ }),
/* 39 */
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
const mongoose_1 = __webpack_require__(35);
const mongoose_2 = __webpack_require__(38);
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
/* 40 */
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
const mongoose_1 = __webpack_require__(35);
const mongoose_2 = __webpack_require__(38);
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
/* 41 */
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
var OrdersController_1;
var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.OrdersController = void 0;
const common_1 = __webpack_require__(15);
const microservices_1 = __webpack_require__(16);
const contracts_1 = __webpack_require__(27);
const observability_1 = __webpack_require__(2);
const orders_service_1 = __webpack_require__(42);
let OrdersController = OrdersController_1 = class OrdersController {
    constructor(ordersService) {
        this.ordersService = ordersService;
        this.logger = new common_1.Logger(OrdersController_1.name);
    }
    ack(context) {
        context.getChannelRef().ack(context.getMessage());
    }
    async checkout(cmd, ctx) {
        try {
            return await this.ordersService.checkout(cmd);
        }
        finally {
            this.ack(ctx);
        }
    }
    async findMy(cmd, ctx) {
        try {
            return await this.ordersService.getMyOrders(cmd.userId, cmd.page, cmd.limit);
        }
        finally {
            this.ack(ctx);
        }
    }
    async findOne(cmd, ctx) {
        try {
            return await this.ordersService.findById(cmd.orderId, cmd.userId, cmd.role);
        }
        finally {
            this.ack(ctx);
        }
    }
    async cancel(cmd, ctx) {
        try {
            return await this.ordersService.cancel(cmd.orderId, cmd.userId);
        }
        finally {
            this.ack(ctx);
        }
    }
    async dashboard(ctx) {
        try {
            return await this.ordersService.getDashboardStats();
        }
        finally {
            this.ack(ctx);
        }
    }
    onPaymentSucceeded(evt, ctx) {
        return (0, observability_1.consumeWithRetry)(ctx, () => this.ordersService.markPaymentStatus(evt.paymentIntentId, 'paid'), {
            queue: contracts_1.QUEUES.ORDERS,
            logger: this.logger,
        });
    }
    onPaymentFailed(evt, ctx) {
        return (0, observability_1.consumeWithRetry)(ctx, () => this.ordersService.markPaymentStatus(evt.paymentIntentId, 'failed'), {
            queue: contracts_1.QUEUES.ORDERS,
            logger: this.logger,
        });
    }
};
exports.OrdersController = OrdersController;
__decorate([
    (0, microservices_1.MessagePattern)(contracts_1.ORDERS_PATTERNS.CHECKOUT),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_b = typeof contracts_1.CheckoutCommand !== "undefined" && contracts_1.CheckoutCommand) === "function" ? _b : Object, typeof (_c = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _c : Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "checkout", null);
__decorate([
    (0, microservices_1.MessagePattern)(contracts_1.ORDERS_PATTERNS.FIND_MY),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_d = typeof contracts_1.FindMyOrdersCommand !== "undefined" && contracts_1.FindMyOrdersCommand) === "function" ? _d : Object, typeof (_e = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _e : Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "findMy", null);
__decorate([
    (0, microservices_1.MessagePattern)(contracts_1.ORDERS_PATTERNS.FIND_ONE),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_f = typeof contracts_1.FindOneOrderCommand !== "undefined" && contracts_1.FindOneOrderCommand) === "function" ? _f : Object, typeof (_g = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _g : Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "findOne", null);
__decorate([
    (0, microservices_1.MessagePattern)(contracts_1.ORDERS_PATTERNS.CANCEL),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_h = typeof contracts_1.CancelOrderCommand !== "undefined" && contracts_1.CancelOrderCommand) === "function" ? _h : Object, typeof (_j = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _j : Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "cancel", null);
__decorate([
    (0, microservices_1.MessagePattern)(contracts_1.ORDERS_PATTERNS.DASHBOARD_STATS),
    __param(0, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_k = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _k : Object]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "dashboard", null);
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.ORDER_EVENTS.PAYMENT_SUCCEEDED),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_l = typeof contracts_1.OrderPaymentStatusEvent !== "undefined" && contracts_1.OrderPaymentStatusEvent) === "function" ? _l : Object, typeof (_m = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _m : Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "onPaymentSucceeded", null);
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.ORDER_EVENTS.PAYMENT_FAILED),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_o = typeof contracts_1.OrderPaymentStatusEvent !== "undefined" && contracts_1.OrderPaymentStatusEvent) === "function" ? _o : Object, typeof (_p = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _p : Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "onPaymentFailed", null);
exports.OrdersController = OrdersController = OrdersController_1 = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [typeof (_a = typeof orders_service_1.OrdersService !== "undefined" && orders_service_1.OrdersService) === "function" ? _a : Object])
], OrdersController);


/***/ }),
/* 42 */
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
exports.OrdersService = void 0;
const common_1 = __webpack_require__(15);
const mongoose_1 = __webpack_require__(35);
const mongoose_2 = __webpack_require__(38);
const microservices_1 = __webpack_require__(16);
const schemas_1 = __webpack_require__(36);
const schemas_2 = __webpack_require__(36);
const schemas_3 = __webpack_require__(36);
const contracts_1 = __webpack_require__(27);
let OrdersService = class OrdersService {
    constructor(orderModel, cartModel, productModel, mailClient) {
        this.orderModel = orderModel;
        this.cartModel = cartModel;
        this.productModel = productModel;
        this.mailClient = mailClient;
    }
    async checkout(cmd) {
        const userId = cmd.user.sub;
        const cart = await this.cartModel.findOne({ userId }).populate('items.product');
        if (!cart || cart.items.length === 0) {
            throw new common_1.BadRequestException('Your cart is empty');
        }
        for (const item of cart.items) {
            const product = item.product;
            if (product.stock < item.quantity) {
                throw new common_1.BadRequestException(`Insufficient stock for ${product.name}`);
            }
        }
        const order = await this.orderModel.create({
            user: userId,
            items: cart.items.map((item) => ({
                product: item.product._id,
                variantSku: item.variantSku,
                quantity: item.quantity,
                price: item.price,
                subtotal: item.subtotal,
            })),
            shippingAddress: cmd.shippingAddress,
            paymentMethod: cmd.paymentMethod,
            paymentIntentId: cmd.paymentIntentId,
            couponCode: cmd.couponCode,
            notes: cmd.notes,
            subtotal: cart.subtotal,
            discount: cart.discount,
            tax: cart.tax,
            shipping: cart.shipping,
            total: cart.total,
            paymentStatus: cmd.paymentMethod === 'cod' ? 'pending' : 'paid',
            status: 'confirmed',
        });
        for (const item of cart.items) {
            await this.productModel.findByIdAndUpdate(item.product._id, { $inc: { stock: -item.quantity } });
        }
        await this.cartModel.findByIdAndDelete(cart._id);
        this.mailClient.emit(contracts_1.MAIL_EVENTS.ORDER_CONFIRMATION, {
            email: cmd.user.email,
            firstName: cmd.user.firstName,
            orderId: order._id.toString(),
            orderNumber: order.orderNumber,
            total: order.total,
            items: order.items,
            shippingAddress: order.shippingAddress,
        }).subscribe({ error: () => { } });
        return order.populate('items.product');
    }
    async getMyOrders(userId, page = 1, limit = 10) {
        const skip = (page - 1) * limit;
        const [orders, total] = await Promise.all([
            this.orderModel
                .find({ user: userId })
                .populate('items.product', 'name images price')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            this.orderModel.countDocuments({ user: userId }),
        ]);
        return { data: orders, total, page, limit, totalPages: Math.ceil(total / limit), hasNext: page * limit < total, hasPrev: page > 1 };
    }
    async findById(orderId, userId, role) {
        const order = await this.orderModel
            .findById(orderId)
            .populate('items.product', 'name images price brand')
            .populate('user', 'firstName lastName email')
            .lean();
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        if (role !== 'admin' && order.user.toString() !== userId) {
            throw new common_1.ForbiddenException('Not your order');
        }
        return order;
    }
    async cancel(orderId, userId) {
        const order = await this.orderModel.findById(orderId);
        if (!order)
            throw new common_1.NotFoundException('Order not found');
        if (order.user.toString() !== userId)
            throw new common_1.ForbiddenException('Not your order');
        if (!['pending', 'confirmed'].includes(order.status)) {
            throw new common_1.BadRequestException('Order cannot be cancelled at this stage');
        }
        order.status = 'cancelled';
        await order.save();
        for (const item of order.items) {
            await this.productModel.findByIdAndUpdate(item.product, { $inc: { stock: item.quantity } });
        }
        this.mailClient.emit(contracts_1.MAIL_EVENTS.ORDER_CANCELLED, {
            orderId: order._id.toString(),
            orderNumber: order.orderNumber,
            total: order.total,
        }).subscribe({ error: () => { } });
        return order;
    }
    async markPaymentStatus(paymentIntentId, status) {
        if (!paymentIntentId)
            return;
        await this.orderModel.updateOne({ paymentIntentId }, { $set: { paymentStatus: status } });
    }
    async getDashboardStats() {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const pipeline = [
            {
                $facet: {
                    revenue: [
                        { $match: { paymentStatus: 'paid', createdAt: { $gte: startOfMonth } } },
                        { $group: { _id: null, total: { $sum: '$total' } } },
                    ],
                    ordersToday: [
                        { $match: { createdAt: { $gte: startOfDay } } },
                        { $count: 'count' },
                    ],
                    pendingOrders: [
                        { $match: { status: 'pending' } },
                        { $count: 'count' },
                    ],
                    revenueTrend: [
                        { $match: { paymentStatus: 'paid', createdAt: { $gte: new Date(Date.now() - 7 * 86400000) } } },
                        {
                            $group: {
                                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                                revenue: { $sum: '$total' },
                                count: { $sum: 1 },
                            },
                        },
                        { $sort: { _id: 1 } },
                    ],
                    topProducts: [
                        { $match: { paymentStatus: 'paid', createdAt: { $gte: startOfMonth } } },
                        { $unwind: '$items' },
                        { $group: { _id: '$items.product', totalQty: { $sum: '$items.quantity' }, revenue: { $sum: '$items.subtotal' } } },
                        { $sort: { totalQty: -1 } },
                        { $limit: 5 },
                        { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'product' } },
                        { $unwind: '$product' },
                        { $project: { name: '$product.name', totalQty: 1, revenue: 1 } },
                    ],
                },
            },
        ];
        const [result] = await this.orderModel.aggregate(pipeline);
        return {
            revenue: result.revenue[0]?.total ?? 0,
            ordersToday: result.ordersToday[0]?.count ?? 0,
            pendingOrders: result.pendingOrders[0]?.count ?? 0,
            revenueTrend: result.revenueTrend,
            topProducts: result.topProducts,
        };
    }
};
exports.OrdersService = OrdersService;
exports.OrdersService = OrdersService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, mongoose_1.InjectModel)(schemas_1.Order.name)),
    __param(1, (0, mongoose_1.InjectModel)(schemas_2.Cart.name)),
    __param(2, (0, mongoose_1.InjectModel)(schemas_3.Product.name)),
    __param(3, (0, common_1.Inject)(contracts_1.CLIENTS.MAIL)),
    __metadata("design:paramtypes", [typeof (_a = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _a : Object, typeof (_b = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _b : Object, typeof (_c = typeof mongoose_2.Model !== "undefined" && mongoose_2.Model) === "function" ? _c : Object, typeof (_d = typeof microservices_1.ClientProxy !== "undefined" && microservices_1.ClientProxy) === "function" ? _d : Object])
], OrdersService);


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
const config_1 = __webpack_require__(24);
const common_1 = __webpack_require__(15);
const nestjs_pino_1 = __webpack_require__(11);
const contracts_1 = __webpack_require__(27);
const observability_1 = __webpack_require__(2);
const orders_service_module_1 = __webpack_require__(34);
async function bootstrap() {
    const app = await core_1.NestFactory.create(orders_service_module_1.OrdersServiceModule, { bufferLogs: true });
    app.useLogger(app.get(nestjs_pino_1.Logger));
    const config = app.get(config_1.ConfigService);
    const url = config.get('rabbitmq.url');
    await (0, observability_1.assertRmqTopology)(url, contracts_1.QUEUES.ORDERS);
    app.useGlobalFilters(new observability_1.AllExceptionsRpcFilter());
    app.useGlobalPipes(new common_1.ValidationPipe({ transform: true, whitelist: true }));
    app.connectMicroservice((0, observability_1.buildConsumerOptionsWithDlx)(url, contracts_1.QUEUES.ORDERS));
    app.enableShutdownHooks();
    await app.startAllMicroservices();
    const healthPort = Number(process.env.ORDERS_HEALTH_PORT ?? 3011);
    await app.listen(healthPort);
    app.get(nestjs_pino_1.Logger).log(`🛒 orders-service: RMQ "${contracts_1.QUEUES.ORDERS}" + health on :${healthPort}`);
}
bootstrap();

})();

/******/ })()
;