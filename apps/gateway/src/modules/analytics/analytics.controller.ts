// Admin dashboard stats — computed by aggregation in the orders-service.
// The gateway just forwards the request over RabbitMQ.
import { Controller, Get, UseGuards, Inject } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { rpcCall } from '@app/observability';
import { CLIENTS, ORDERS_PATTERNS } from '@app/contracts';

@Controller('analytics')
@UseGuards(RolesGuard)
@Roles(Role.Admin)
export class AnalyticsController {
  constructor(@Inject(CLIENTS.ORDERS) private readonly ordersClient: ClientProxy) {}

  @Get('dashboard')
  getDashboard() {
    return this.ordersClient.send(ORDERS_PATTERNS.DASHBOARD_STATS, {}).pipe(rpcCall());
  }
}
