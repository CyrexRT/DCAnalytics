import { Controller, Get } from '@nestjs/common';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  summary() {
    return this.dashboardService.summary();
  }

  @Get('racks')
  racks() {
    return this.dashboardService.racks();
  }

  @Get('health')
  health() {
    return this.dashboardService.healthOverview();
  }
}
