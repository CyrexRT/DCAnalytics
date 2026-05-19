import { apiRequest } from './client';
import type { DashboardSummary, RackSnapshot } from '../types/dashboard';

export const dashboardApi = {
  summary: () => apiRequest<DashboardSummary>('/dashboard/summary'),
  racks: () => apiRequest<RackSnapshot[]>('/dashboard/racks'),
};
