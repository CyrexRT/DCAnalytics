import { Controller, Get, Query } from '@nestjs/common';
import { ReportsService, ReportAnalyticsQuery } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('analytics')
  analytics(@Query() query: ReportAnalyticsQuery) {
    return this.reportsService.analytics(query);
  }
}
