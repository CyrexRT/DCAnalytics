import { Body, Controller, Post } from '@nestjs/common';
import { AiAnalyticsService, AiSummaryRequest } from './ai-analytics.service';

@Controller('ai')
export class AiAnalyticsController {
  constructor(private readonly aiAnalyticsService: AiAnalyticsService) {}

  @Post('summary')
  summary(@Body() body: AiSummaryRequest) {
    return this.aiAnalyticsService.summary(body);
  }
}
