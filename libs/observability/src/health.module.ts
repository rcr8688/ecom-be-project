// Reusable health endpoints via @nestjs/terminus:
//   GET /health        — full readiness (RabbitMQ reachable, Mongo reachable)
//   GET /health/live   — liveness (process is up)
// Each service mounts this; pure RMQ services open a tiny HTTP server just for it.
import { Module, DynamicModule, Controller, Get, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  TerminusModule, HealthCheck, HealthCheckService,
  MicroserviceHealthIndicator, MongooseHealthIndicator, HealthIndicatorFunction,
} from '@nestjs/terminus';
import { Transport } from '@nestjs/microservices';

export interface HealthOptions {
  serviceName: string;
  checkMongo: boolean;
}

const HEALTH_OPTS = 'HEALTH_OPTS';

@Controller('health')
class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly micro: MicroserviceHealthIndicator,
    private readonly mongoose: MongooseHealthIndicator,
    private readonly config: ConfigService,
    @Inject(HEALTH_OPTS) private readonly opts: HealthOptions,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    const rmqUrl = this.config.get<string>('rabbitmq.url') ?? 'amqp://guest:guest@localhost:5672';
    const checks: HealthIndicatorFunction[] = [
      () =>
        this.micro.pingCheck('rabbitmq', {
          transport: Transport.RMQ,
          options: { urls: [rmqUrl] },
          timeout: 3000,
        }),
    ];
    if (this.opts.checkMongo) {
      checks.push(() => this.mongoose.pingCheck('mongodb', { timeout: 3000 }));
    }
    return this.health.check(checks);
  }

  @Get('live')
  @HealthCheck()
  live() {
    return this.health.check([]);
  }
}

@Module({})
export class ObservabilityHealthModule {
  static forService(opts: HealthOptions): DynamicModule {
    return {
      module: ObservabilityHealthModule,
      imports: [TerminusModule],
      controllers: [HealthController],
      providers: [{ provide: HEALTH_OPTS, useValue: opts }],
    };
  }
}
