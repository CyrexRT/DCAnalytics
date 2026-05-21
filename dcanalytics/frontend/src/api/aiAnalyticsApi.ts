import { apiRequest } from './client';
import type { AiSummary, AiSummaryRequest } from '../types/aiAnalytics';

export const aiAnalyticsApi = {
  summary(payload: AiSummaryRequest) {
    return apiRequest<AiSummary>('/ai/summary', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
