/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ([
/* 0 */,
/* 1 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
const observability_1 = __webpack_require__(2);
(0, observability_1.startTracing)('mailer-service');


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
exports.MailerServiceModule = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
const contracts_1 = __webpack_require__(27);
const observability_1 = __webpack_require__(2);
const mailer_controller_1 = __webpack_require__(35);
const email_service_1 = __webpack_require__(36);
let MailerServiceModule = class MailerServiceModule {
};
exports.MailerServiceModule = MailerServiceModule;
exports.MailerServiceModule = MailerServiceModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
                load: [contracts_1.configuration],
                envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
            }),
            (0, observability_1.buildLoggerModule)('mailer-service'),
            observability_1.ObservabilityHealthModule.forService({ serviceName: 'mailer-service', checkMongo: false }),
        ],
        controllers: [mailer_controller_1.MailerController],
        providers: [email_service_1.EmailService],
    })
], MailerServiceModule);


/***/ }),
/* 35 */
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
var MailerController_1;
var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.MailerController = void 0;
const common_1 = __webpack_require__(15);
const microservices_1 = __webpack_require__(16);
const contracts_1 = __webpack_require__(27);
const observability_1 = __webpack_require__(2);
const email_service_1 = __webpack_require__(36);
let MailerController = MailerController_1 = class MailerController {
    constructor(email) {
        this.email = email;
        this.logger = new common_1.Logger(MailerController_1.name);
    }
    handle(ctx, work) {
        return (0, observability_1.consumeWithRetry)(ctx, work, {
            queue: contracts_1.QUEUES.MAIL,
            maxAttempts: 3,
            baseBackoffMs: 2000,
            logger: this.logger,
        });
    }
    userRegistered(p, ctx) {
        return this.handle(ctx, () => this.email.sendWelcome(p));
    }
    passwordReset(p, ctx) {
        return this.handle(ctx, () => this.email.sendPasswordReset(p));
    }
    passwordChanged(p, ctx) {
        return this.handle(ctx, () => this.email.sendPasswordChanged(p));
    }
    chatNotification(p, ctx) {
        return this.handle(ctx, () => this.email.sendChatNotification(p));
    }
    orderConfirmation(p, ctx) {
        return this.handle(ctx, () => this.email.sendOrderConfirmation(p));
    }
    orderShipped(p, ctx) {
        return this.handle(ctx, () => this.email.sendOrderShipped(p));
    }
    orderCancelled(p, ctx) {
        return this.handle(ctx, () => this.email.sendOrderCancelled(p));
    }
    paymentFailed(p, ctx) {
        return this.handle(ctx, () => this.email.sendPaymentFailed(p));
    }
};
exports.MailerController = MailerController;
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.MAIL_EVENTS.USER_REGISTERED),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_b = typeof contracts_1.UserRegisteredMail !== "undefined" && contracts_1.UserRegisteredMail) === "function" ? _b : Object, typeof (_c = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _c : Object]),
    __metadata("design:returntype", void 0)
], MailerController.prototype, "userRegistered", null);
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.MAIL_EVENTS.PASSWORD_RESET),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_d = typeof contracts_1.PasswordResetMail !== "undefined" && contracts_1.PasswordResetMail) === "function" ? _d : Object, typeof (_e = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _e : Object]),
    __metadata("design:returntype", void 0)
], MailerController.prototype, "passwordReset", null);
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.MAIL_EVENTS.PASSWORD_CHANGED),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_f = typeof contracts_1.PasswordChangedMail !== "undefined" && contracts_1.PasswordChangedMail) === "function" ? _f : Object, typeof (_g = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _g : Object]),
    __metadata("design:returntype", void 0)
], MailerController.prototype, "passwordChanged", null);
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.MAIL_EVENTS.CHAT_NOTIFICATION),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_h = typeof contracts_1.ChatNotificationMail !== "undefined" && contracts_1.ChatNotificationMail) === "function" ? _h : Object, typeof (_j = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _j : Object]),
    __metadata("design:returntype", void 0)
], MailerController.prototype, "chatNotification", null);
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.MAIL_EVENTS.ORDER_CONFIRMATION),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_k = typeof contracts_1.OrderMail !== "undefined" && contracts_1.OrderMail) === "function" ? _k : Object, typeof (_l = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _l : Object]),
    __metadata("design:returntype", void 0)
], MailerController.prototype, "orderConfirmation", null);
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.MAIL_EVENTS.ORDER_SHIPPED),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_m = typeof contracts_1.OrderMail !== "undefined" && contracts_1.OrderMail) === "function" ? _m : Object, typeof (_o = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _o : Object]),
    __metadata("design:returntype", void 0)
], MailerController.prototype, "orderShipped", null);
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.MAIL_EVENTS.ORDER_CANCELLED),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_p = typeof contracts_1.OrderMail !== "undefined" && contracts_1.OrderMail) === "function" ? _p : Object, typeof (_q = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _q : Object]),
    __metadata("design:returntype", void 0)
], MailerController.prototype, "orderCancelled", null);
__decorate([
    (0, microservices_1.EventPattern)(contracts_1.MAIL_EVENTS.PAYMENT_FAILED),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_r = typeof contracts_1.PaymentFailedMail !== "undefined" && contracts_1.PaymentFailedMail) === "function" ? _r : Object, typeof (_s = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _s : Object]),
    __metadata("design:returntype", void 0)
], MailerController.prototype, "paymentFailed", null);
exports.MailerController = MailerController = MailerController_1 = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [typeof (_a = typeof email_service_1.EmailService !== "undefined" && email_service_1.EmailService) === "function" ? _a : Object])
], MailerController);


/***/ }),
/* 36 */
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
var EmailService_1;
var _a;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.EmailService = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
const nodemailer = __webpack_require__(37);
const handlebars = __webpack_require__(38);
const fs = __webpack_require__(39);
const path = __webpack_require__(40);
let EmailService = EmailService_1 = class EmailService {
    resolveTemplatesDir() {
        const candidates = [
            path.join(__dirname, 'templates'),
            path.join(process.cwd(), 'apps/mailer-service/src/templates'),
            path.join(process.cwd(), 'dist/apps/mailer-service/templates'),
        ];
        return candidates.find(dir => fs.existsSync(dir)) ?? candidates[0];
    }
    constructor(configService) {
        this.configService = configService;
        this.logger = new common_1.Logger(EmailService_1.name);
        this.templatesDir = this.resolveTemplatesDir();
        this.templates = new Map();
        this.transporter = nodemailer.createTransport({
            host: this.configService.get('email.host'),
            port: this.configService.get('email.port'),
            secure: this.configService.get('email.port') === 465,
            auth: {
                user: this.configService.get('email.user'),
                pass: this.configService.get('email.password'),
            },
        });
    }
    async onModuleInit() {
        try {
            const files = fs.readdirSync(this.templatesDir).filter(f => f.endsWith('.hbs'));
            for (const file of files) {
                const name = file.replace(/\.hbs$/, '');
                const source = fs.readFileSync(path.join(this.templatesDir, file), 'utf8');
                this.templates.set(name, handlebars.compile(source));
            }
            this.logger.log(`Pre-compiled ${this.templates.size} email template(s)`);
        }
        catch (err) {
            this.logger.warn(`Could not pre-compile templates from ${this.templatesDir}: ${err.message}`);
        }
        try {
            await this.transporter.verify();
            this.logger.log('SMTP transporter verified');
        }
        catch (err) {
            this.logger.warn(`SMTP verify failed: ${err.message}`);
        }
    }
    get frontend() {
        return this.configService.get('frontend.url');
    }
    async sendWelcome(p) {
        await this.send({
            to: p.email,
            subject: 'Welcome to EcomStore — Verify Your Email',
            template: 'welcome',
            context: { firstName: p.firstName, verifyUrl: `${this.frontend}/auth/verify?token=${p.verifyToken}` },
        });
    }
    async sendPasswordReset(p) {
        await this.send({
            to: p.email,
            subject: 'Reset Your Password — EcomStore',
            template: 'password-reset',
            context: { firstName: p.firstName, resetUrl: `${this.frontend}/auth/reset-password?token=${p.resetToken}`, expiresIn: '1 hour' },
        });
    }
    async sendPasswordChanged(p) {
        await this.send({
            to: p.email,
            subject: 'Your Password Was Changed — EcomStore',
            template: 'password-changed',
            context: { firstName: p.firstName, timestamp: new Date().toLocaleString() },
        });
    }
    async sendChatNotification(p) {
        await this.send({
            to: p.email,
            subject: `New message from ${p.senderName} — EcomStore`,
            template: 'chat-notification',
            context: { firstName: p.firstName, senderName: p.senderName, message: p.message, chatUrl: `${this.frontend}/chat` },
        });
    }
    async sendOrderConfirmation(p) {
        await this.send({
            to: p.email,
            subject: `Order Confirmed — #${p.orderNumber}`,
            template: 'order-confirmation',
            context: {
                firstName: p.firstName,
                orderNumber: p.orderNumber,
                items: p.items,
                total: p.total,
                shippingAddress: p.shippingAddress,
                estimatedDelivery: this.getEstimatedDelivery(),
                trackingUrl: `${this.frontend}/orders/${p.orderId}`,
            },
        });
    }
    async sendOrderShipped(p) {
        await this.send({
            to: p.email,
            subject: `Your Order #${p.orderNumber} Has Shipped!`,
            template: 'order-shipped',
            context: { firstName: p.firstName, orderNumber: p.orderNumber, tracking: p.tracking, trackingUrl: `${this.frontend}/orders/${p.orderId}` },
        });
    }
    async sendOrderCancelled(p) {
        await this.send({
            to: p.email,
            subject: `Order #${p.orderNumber} Cancelled`,
            template: 'order-cancelled',
            context: { firstName: p.firstName, orderNumber: p.orderNumber, total: p.total },
        });
    }
    async sendPaymentFailed(p) {
        await this.send({
            to: p.email,
            subject: `Payment Failed${p.orderNumber ? ` — Order #${p.orderNumber}` : ''}`,
            template: 'payment-failed',
            context: { firstName: p.firstName, orderNumber: p.orderNumber, amount: (p.amount / 100).toFixed(2), reason: p.reason },
        });
    }
    async send(options) {
        if (!options.to) {
            this.logger.warn(`Skipping ${options.template}: no recipient in event payload`);
            return;
        }
        const html = this.compileTemplate(options.template, options.context);
        const from = `EcomStore <${this.configService.get('email.from')}>`;
        try {
            await this.transporter.sendMail({ from, to: options.to, subject: options.subject, html });
            this.logger.log(`Email sent: ${options.template} → ${options.to}`);
        }
        catch (err) {
            this.logger.error(`Failed to send ${options.template} to ${options.to}`, err);
            throw err;
        }
    }
    compileTemplate(templateName, context) {
        const cached = this.templates.get(templateName);
        if (cached)
            return cached(context);
        try {
            const source = fs.readFileSync(path.join(this.templatesDir, `${templateName}.hbs`), 'utf8');
            const template = handlebars.compile(source);
            this.templates.set(templateName, template);
            return template(context);
        }
        catch {
            return `<p>${JSON.stringify(context)}</p>`;
        }
    }
    getEstimatedDelivery() {
        const date = new Date();
        date.setDate(date.getDate() + 5);
        return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    }
};
exports.EmailService = EmailService;
exports.EmailService = EmailService = EmailService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeof (_a = typeof config_1.ConfigService !== "undefined" && config_1.ConfigService) === "function" ? _a : Object])
], EmailService);


/***/ }),
/* 37 */
/***/ ((module) => {

module.exports = require("nodemailer");

/***/ }),
/* 38 */
/***/ ((module) => {

module.exports = require("handlebars");

/***/ }),
/* 39 */
/***/ ((module) => {

module.exports = require("fs");

/***/ }),
/* 40 */
/***/ ((module) => {

module.exports = require("path");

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
const nestjs_pino_1 = __webpack_require__(11);
const contracts_1 = __webpack_require__(27);
const observability_1 = __webpack_require__(2);
const mailer_service_module_1 = __webpack_require__(34);
async function bootstrap() {
    const app = await core_1.NestFactory.create(mailer_service_module_1.MailerServiceModule, { bufferLogs: true });
    app.useLogger(app.get(nestjs_pino_1.Logger));
    const config = app.get(config_1.ConfigService);
    const url = config.get('rabbitmq.url');
    await (0, observability_1.assertRmqTopology)(url, contracts_1.QUEUES.MAIL);
    app.useGlobalFilters(new observability_1.AllExceptionsRpcFilter());
    app.connectMicroservice((0, observability_1.buildConsumerOptionsWithDlx)(url, contracts_1.QUEUES.MAIL));
    app.enableShutdownHooks();
    await app.startAllMicroservices();
    const healthPort = Number(process.env.MAILER_HEALTH_PORT ?? 3013);
    await app.listen(healthPort);
    app.get(nestjs_pino_1.Logger).log(`📧 mailer-service: RMQ "${contracts_1.QUEUES.MAIL}" + health on :${healthPort}`);
}
bootstrap();

})();

/******/ })()
;