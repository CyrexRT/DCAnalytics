import { apiRequest } from './client';
import type { DashboardSummary, RackHealth, RackSnapshot } from '../types/dashboard';

export const dashboardApi = {
  summary: () => apiRequest<DashboardSummary>('/dashboard/summary'),
  racks: () => apiRequest<RackSnapshot[]>('/dashboard/racks'),
  health: () => apiRequest<RackHealth[]>('/dashboard/health'),
};
