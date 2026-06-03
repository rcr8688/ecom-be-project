// Runtime config endpoint — consumed by Angular APP_INITIALIZER
import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SetMetadata } from '@nestjs/common';
import { IS_PUBLIC_KEY } from '../../common/guards/jwt-auth.guard';

const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

@Controller('config')
export class ConfigController {
  constructor(private configService: ConfigService) {}

  @Public()
  @Get('runtime')
  getRuntimeConfig() {
    // Only expose frontend-safe config (no secrets)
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
}
