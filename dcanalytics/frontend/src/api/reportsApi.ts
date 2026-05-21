import { apiRequest } from './client';
import type { ReportAnalytics, ReportPeriod, ReportScope } from '../types/reports';

export type ReportAnalyticsParams = {
  period: ReportPeriod;
  scope: ReportScope;
  dataCenterId?: string;
  floorId?: string;
  hallId?: string;
  rackName?: string;
};

export const reportsApi = {
  analytics(params: ReportAnalyticsParams) {
    const search = new URLSearchParams();
    search.set('period', params.period);
    search.set('scope', params.scope);
    if (params.dataCenterId) search.set('dataCenterId', params.dataCenterId);
    if (params.floorId) search.set('floorId', params.floorId);
    if (params.hallId) search.set('hallId', params.hallId);
    if (params.rackName) search.set('rackName', params.rackName);
    return apiRequest<ReportAnalytics>(`/reports/analytics?${search.toString()}`);
  },
};
