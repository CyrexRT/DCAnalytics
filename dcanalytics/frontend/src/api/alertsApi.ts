import { apiRequest } from './client';
import type { Alert } from '../types/alerts';

export const alertsApi = {
  active: () => apiRequest<Alert[]>('/alerts/active'),
  resolve: (id: string) => apiRequest<Alert>(`/alerts/${id}/resolve`, { method: 'POST' }),
};
