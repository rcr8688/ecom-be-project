import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class StartupValidatorService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Startup');

  constructor(private readonly config: ConfigService) {}

  onApplicationBootstrap(): void {
    const env = this.config.get<string>('nodeEnv');
    const issues: string[] = [];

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
}
