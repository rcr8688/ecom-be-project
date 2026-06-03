/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ([
/* 0 */,
/* 1 */
/***/ ((__unused_webpack_module, exports, __webpack_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
const observability_1 = __webpack_require__(2);
(0, observability_1.startTracing)('payments-service');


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
exports.PaymentsServiceModule = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
const microservices_1 = __webpack_require__(16);
const contracts_1 = __webpack_require__(27);
const observability_1 = __webpack_require__(2);
const payments_controller_1 = __webpack_require__(35);
const payments_service_1 = __webpack_require__(36);
let PaymentsServiceModule = class PaymentsServiceModule {
};
exports.PaymentsServiceModule = PaymentsServiceModule;
exports.PaymentsServiceModule = PaymentsServiceModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
                load: [contracts_1.configuration],
                envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
            }),
            (0, observability_1.buildLoggerModule)('payments-service'),
            observability_1.ObservabilityHealthModule.forService({ serviceName: 'payments-service', checkMongo: false }),
            microservices_1.ClientsModule.registerAsync([
                {
                    name: contracts_1.CLIENTS.ORDERS,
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
        controllers: [payments_controller_1.PaymentsController],
        providers: [payments_service_1.PaymentsService],
    })
], PaymentsServiceModule);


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
var _a, _b, _c, _d, _e;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.PaymentsController = void 0;
const common_1 = __webpack_require__(15);
const microservices_1 = __webpack_require__(16);
const contracts_1 = __webpack_require__(27);
const payments_service_1 = __webpack_require__(36);
let PaymentsController = class PaymentsController {
    constructor(paymentsService) {
        this.paymentsService = paymentsService;
    }
    ack(ctx) {
        ctx.getChannelRef().ack(ctx.getMessage());
    }
    async createIntent(cmd, ctx) {
        try {
            return await this.paymentsService.createPaymentIntent(cmd);
        }
        finally {
            this.ack(ctx);
        }
    }
    async handleWebhook(cmd, ctx) {
        try {
            return await this.paymentsService.handleWebhook(cmd.payloadBase64, cmd.signature);
        }
        finally {
            this.ack(ctx);
        }
    }
};
exports.PaymentsController = PaymentsController;
__decorate([
    (0, microservices_1.MessagePattern)(contracts_1.PAYMENTS_PATTERNS.CREATE_INTENT),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_b = typeof contracts_1.CreateIntentCommand !== "undefined" && contracts_1.CreateIntentCommand) === "function" ? _b : Object, typeof (_c = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _c : Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "createIntent", null);
__decorate([
    (0, microservices_1.MessagePattern)(contracts_1.PAYMENTS_PATTERNS.HANDLE_WEBHOOK),
    __param(0, (0, microservices_1.Payload)()),
    __param(1, (0, microservices_1.Ctx)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [typeof (_d = typeof contracts_1.WebhookCommand !== "undefined" && contracts_1.WebhookCommand) === "function" ? _d : Object, typeof (_e = typeof microservices_1.RmqContext !== "undefined" && microservices_1.RmqContext) === "function" ? _e : Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "handleWebhook", null);
exports.PaymentsController = PaymentsController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [typeof (_a = typeof payments_service_1.PaymentsService !== "undefined" && payments_service_1.PaymentsService) === "function" ? _a : Object])
], PaymentsController);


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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var PaymentsService_1;
var _a, _b, _c;
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.PaymentsService = void 0;
const common_1 = __webpack_require__(15);
const config_1 = __webpack_require__(24);
const microservices_1 = __webpack_require__(16);
const stripe_1 = __webpack_require__(37);
const contracts_1 = __webpack_require__(27);
let PaymentsService = PaymentsService_1 = class PaymentsService {
    constructor(configService, ordersClient, mailClient) {
        this.configService = configService;
        this.ordersClient = ordersClient;
        this.mailClient = mailClient;
        this.logger = new common_1.Logger(PaymentsService_1.name);
        this.stripe = new stripe_1.default(this.configService.get('stripe.secretKey') ?? '', {
            apiVersion: '2023-10-16',
        });
    }
    async createPaymentIntent(cmd) {
        const amount = cmd.amount;
        if (amount <= 0)
            throw new common_1.BadRequestException('Invalid amount');
        try {
            const intent = await this.stripe.paymentIntents.create({
                amount: Math.round(amount),
                currency: cmd.currency ?? 'usd',
                automatic_payment_methods: { enabled: true },
                metadata: cmd.metadata ?? {},
            });
            return { clientSecret: intent.client_secret };
        }
        catch (err) {
            this.logger.error('Stripe createPaymentIntent failed', err);
            throw new common_1.BadRequestException('Payment processing error');
        }
    }
    async handleWebhook(payloadBase64, signature) {
        const webhookSecret = this.configService.get('stripe.webhookSecret');
        const payload = Buffer.from(payloadBase64, 'base64');
        let event;
        try {
            event = this.stripe.webhooks.constructEvent(payload, signature, webhookSecret);
        }
        catch {
            throw new common_1.BadRequestException('Invalid webhook signature');
        }
        switch (event.type) {
            case 'payment_intent.succeeded': {
                const intent = event.data.object;
                this.emit(this.ordersClient, contracts_1.ORDER_EVENTS.PAYMENT_SUCCEEDED, { paymentIntentId: intent.id });
                break;
            }
            case 'payment_intent.payment_failed': {
                const intent = event.data.object;
                this.emit(this.ordersClient, contracts_1.ORDER_EVENTS.PAYMENT_FAILED, { paymentIntentId: intent.id });
                this.emit(this.mailClient, contracts_1.MAIL_EVENTS.PAYMENT_FAILED, {
                    email: intent.receipt_email ?? intent.metadata?.email,
                    amount: intent.amount,
                    orderNumber: intent.metadata?.orderNumber,
                    reason: intent.last_payment_error?.message,
                });
                break;
            }
            default:
                this.logger.debug(`Unhandled Stripe event: ${event.type}`);
        }
        return { received: true };
    }
    emit(client, pattern, payload) {
        client.emit(pattern, payload).subscribe({ error: () => { } });
    }
};
exports.PaymentsService = PaymentsService;
exports.PaymentsService = PaymentsService = PaymentsService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)(contracts_1.CLIENTS.ORDERS)),
    __param(2, (0, common_1.Inject)(contracts_1.CLIENTS.MAIL)),
    __metadata("design:paramtypes", [typeof (_a = typeof config_1.ConfigService !== "undefined" && config_1.ConfigService) === "function" ? _a : Object, typeof (_b = typeof microservices_1.ClientProxy !== "undefined" && microservices_1.ClientProxy) === "function" ? _b : Object, typeof (_c = typeof microservices_1.ClientProxy !== "undefined" && microservices_1.ClientProxy) === "function" ? _c : Object])
], PaymentsService);


/***/ }),
/* 37 */
/***/ ((module) => {

module.exports = require("stripe");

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
const payments_service_module_1 = __webpack_require__(34);
async function bootstrap() {
    const app = await core_1.NestFactory.create(payments_service_module_1.PaymentsServiceModule, { bufferLogs: true });
    app.useLogger(app.get(nestjs_pino_1.Logger));
    const config = app.get(config_1.ConfigService);
    const url = config.get('rabbitmq.url');
    await (0, observability_1.assertRmqTopology)(url, contracts_1.QUEUES.PAYMENTS);
    app.useGlobalFilters(new observability_1.AllExceptionsRpcFilter());
    app.connectMicroservice((0, observability_1.buildConsumerOptionsWithDlx)(url, contracts_1.QUEUES.PAYMENTS));
    app.enableShutdownHooks();
    await app.startAllMicroservices();
    const healthPort = Number(process.env.PAYMENTS_HEALTH_PORT ?? 3012);
    await app.listen(healthPort);
    app.get(nestjs_pino_1.Logger).log(`💳 payments-service: RMQ "${contracts_1.QUEUES.PAYMENTS}" + health on :${healthPort}`);
}
bootstrap();

})();

/******/ })()
;