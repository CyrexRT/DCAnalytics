import type { ReportAnalytics, ReportPeriod, ReportScope } from './reports';

export type AiSummarySource = 'ollama' | 'fallback';

export type AiSummaryRequest = {
  period: ReportPeriod;
  scope: ReportScope;
  reportData: Partial<ReportAnalytics>;
  dataCenterId?: string;
  floorId?: string;
  hallId?: string;
  rackId?: string;
};

export type AiSummary = {
  source: AiSummarySource;
  generatedAt: string;
  diagnostics?: {
    mode: string;
    model: string;
    baseUrl: string;
    fallbackReason?: string;
  };
  summary: string;
  keyFindings: string[];
  possibleCauses: string[];
  recommendations: string[];
  priorityActions: string[];
  forecast: string;
  confidenceNote: string;
};
