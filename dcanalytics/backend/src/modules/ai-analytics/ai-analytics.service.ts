import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type ReportPeriod = 'last10m' | 'day' | 'week' | 'month';

type AiSummarySource = 'ollama' | 'fallback';

type AiSummaryResponse = {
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

export type AiSummaryRequest = {
  period: ReportPeriod;
  scope: string;
  reportData: {
    infrastructureSummary?: Record<string, unknown>;
    healthSummary?: Record<string, unknown>;
    temperatureSummary?: Record<string, unknown>;
    humiditySummary?: Record<string, unknown>;
    powerSummary?: Record<string, unknown>;
    incidentSummary?: Record<string, unknown>;
    problemAreas?: Record<string, unknown>;
    analytics?: {
      mainRisks?: string[];
      recommendations?: string[];
      problematicRacks?: Array<Record<string, unknown>>;
    };
    chartData?: Record<string, Array<{ label: string; value: number }>>;
  };
  dataCenterId?: string;
  floorId?: string;
  hallId?: string;
  rackId?: string;
};

@Injectable()
export class AiAnalyticsService {
  constructor(private readonly configService: ConfigService) {}

  async summary(request: AiSummaryRequest): Promise<AiSummaryResponse> {
    const preparedData = this.prepareReportData(request);
    const diagnostics = this.diagnostics();
    const fallback = this.fallbackSummary(request, preparedData, diagnostics);

    if (diagnostics.mode !== 'ollama') {
      return {
        ...fallback,
        diagnostics: { ...diagnostics, fallbackReason: `AI_SUMMARY_MODE=${diagnostics.mode}` },
      };
    }

    try {
      const ollamaResponse = await this.askOllama(preparedData);
      return {
        ...this.normalizeOllamaResponse(ollamaResponse, fallback, request.period),
        source: 'ollama',
        generatedAt: new Date().toISOString(),
        diagnostics,
      };
    } catch (error) {
      console.warn('Ollama AI summary unavailable, using fallback summary.', error);
      return {
        ...fallback,
        diagnostics: { ...diagnostics, fallbackReason: error instanceof Error ? error.message : 'Unknown Ollama error' },
      };
    }
  }

  private async askOllama(preparedData: Record<string, unknown>) {
    const { baseUrl, model } = this.diagnostics();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 40_000);

    try {
      const response = await fetch(`${baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          stream: false,
          format: 'json',
          system: [
            'You are a data center infrastructure monitoring analyst.',
            'Analyze only the provided report data.',
            'Do not invent exact numbers that are not present.',
            'Do not calculate deviations from a norm unless the norm and deviation are explicitly provided.',
            'Be concise, practical and operational.',
            'Return the answer in Russian.',
            'Use clear Russian engineering language. Do not mix English words into Russian prose.',
            'Keep only standard technical abbreviations unchanged: PDU, UPS, SLA, API, DCIM, 42U.',
            'Translate domain terms into Russian: rack/racks = стойка/стойки, trend = динамика, power = питание or энергопотребление, temperature = температура, humidity = влажность, overheated = перегретая, inspection = проверка.',
            'Always identify the concrete dominant problem first: temperature, humidity, power, occupancy, active alerts, sensor offline, open door, or backup power.',
            'Focus on risks, likely causes, operator actions, and what to check first.',
          ].join(' '),
          prompt: [
            'На основе агрегированных данных отчета DCAnalytics подготовь строгую операционную ИИ-сводку на русском языке для дежурного инженера ЦОД.',
            'Сделай сводку более развернутой: summary 2-3 предложения; в keyFindings, possibleCauses, recommendations и priorityActions верни по 4-6 пунктов.',
            'Сначала определи главную конкретную проблему по данным: перегрев, высокая влажность, перегрузка питания, высокая занятость 42U, активные инциденты, offline-датчик, открытая дверь или недоступное резервное питание.',
            'Не используй англо-русскую смесь. Пиши: стойка, перегрев, проверка, корректирующие действия, питание, охлаждение, динамика, энергопотребление, температура, влажность.',
            'Аббревиатуры PDU, UPS и 42U оставляй латиницей ровно в таком виде. Не пиши ПDU, УПС или другие смешанные варианты.',
            'Не пиши temperature, humidity, power, trend, rack, racks, overheated, inspection, performance. Всегда переводи эти слова на русский.',
            'В summary явно назови объект риска: стойка, зал, этаж или ЦОД из problemAreas/problematicRacks. Если scope=currentRack, пиши только про эту стойку.',
            'Для периодов День, Неделя и Месяц используй данные исторического демо-генератора из payload как данные за выбранный период. Для Последних 10 минут используй текущие симулируемые метрики.',
            'Если scope=currentRack, анализируй только выбранную стойку. Если overheatedRacksCount равен 0, не утверждай, что температура превышает норму. Если humidityWarningsCount больше 0, фокусируйся на влажности.',
            `Фактический период этого отчета: ${this.periodLabel((preparedData.period as ReportPeriod) ?? 'last10m')}. Не называй другой период.`,
            'Верни только JSON без markdown со следующими полями:',
            'summary, keyFindings, possibleCauses, recommendations, priorityActions, forecast, confidenceNote.',
            'Все массивы должны содержать короткие практические пункты на русском языке.',
            JSON.stringify(preparedData),
          ].join('\n\n'),
          options: {
            temperature: 0.15,
            num_predict: 1500,
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama HTTP ${response.status}: ${await response.text()}`);
      }

      const data = await response.json() as { response?: string };
      if (!data.response) throw new Error('Ollama returned an empty response.');
      return data.response;
    } finally {
      clearTimeout(timeout);
    }
  }

  private prepareReportData(request: AiSummaryRequest) {
    const reportData = request.reportData ?? {};
    const chartData = reportData.chartData ?? {};

    return {
      period: request.period,
      scope: request.scope,
      selectedObject: {
        dataCenterId: request.dataCenterId,
        floorId: request.floorId,
        hallId: request.hallId,
        rackId: request.rackId,
      },
      periodDataSource: this.periodDataSource(request.period),
      infrastructureSummary: reportData.infrastructureSummary,
      healthSummary: reportData.healthSummary,
      temperatureSummary: reportData.temperatureSummary,
      humiditySummary: reportData.humiditySummary,
      powerSummary: reportData.powerSummary,
      incidentSummary: reportData.incidentSummary,
      problemAreas: reportData.problemAreas,
      analytics: {
        mainRisks: reportData.analytics?.mainRisks?.slice(0, 6) ?? [],
        recommendations: reportData.analytics?.recommendations?.slice(0, 6) ?? [],
        problematicRacks: reportData.analytics?.problematicRacks?.slice(0, 8) ?? [],
      },
      trendSummary: {
        temperature: this.summarizeTrend(chartData.temperatureTrend),
        power: this.summarizeTrend(chartData.powerTrend),
        occupancy: this.summarizeTrend(chartData.occupancyTrend),
      },
      periodInterpretation: this.periodInterpretation(request.period, chartData),
    };
  }

  private summarizeTrend(points?: Array<{ label: string; value: number }>) {
    if (!points?.length) return null;
    const values = points.map((point) => point.value);
    const first = values[0];
    const last = values[values.length - 1];
    return {
      pointsCount: points.length,
      first,
      last,
      min: this.round(Math.min(...values)),
      max: this.round(Math.max(...values)),
      direction: last > first ? 'up' : last < first ? 'down' : 'stable',
    };
  }

  private normalizeOllamaResponse(raw: string, fallback: AiSummaryResponse, period: ReportPeriod): Omit<AiSummaryResponse, 'source' | 'generatedAt'> {
    const parsed = JSON.parse(raw) as Partial<AiSummaryResponse>;
    return {
      summary: this.cleanText(this.stringOrFallback(parsed.summary, fallback.summary), period),
      keyFindings: this.listOrFallback(parsed.keyFindings, fallback.keyFindings, period),
      possibleCauses: this.listOrFallback(parsed.possibleCauses, fallback.possibleCauses, period),
      recommendations: this.listOrFallback(parsed.recommendations, fallback.recommendations, period),
      priorityActions: this.listOrFallback(parsed.priorityActions, fallback.priorityActions, period),
      forecast: this.cleanText(this.stringOrFallback(parsed.forecast, fallback.forecast), period),
      confidenceNote: this.cleanText(this.stringOrFallback(parsed.confidenceNote, 'Сводка сформирована локальной моделью Ollama на основе агрегированных метрик отчета. Точность зависит от полноты телеметрии и корректности текущих данных мониторинга.'), period),
    };
  }

  private fallbackSummary(request: AiSummaryRequest, preparedData: Record<string, unknown>, diagnostics: AiSummaryResponse['diagnostics']): AiSummaryResponse {
    const data = preparedData as {
      healthSummary?: { criticalRacksCount?: number; warningRacksCount?: number; averageHealthScore?: number };
      temperatureSummary?: { averageTemperature?: number; peakTemperature?: number; overheatedRacksCount?: number };
      powerSummary?: { totalPowerUsage?: number; overloadedRacksCount?: number };
      incidentSummary?: { activeAlertsCount?: number; criticalAlertsCount?: number };
      problemAreas?: { mostProblematicRack?: string; mostProblematicHall?: string };
      analytics?: { mainRisks?: string[]; recommendations?: string[]; problematicRacks?: Array<Record<string, unknown>> };
      trendSummary?: { temperature?: { direction?: string }; power?: { direction?: string } };
      periodDataSource?: string;
    };
    const critical = Number(data.healthSummary?.criticalRacksCount ?? 0);
    const warning = Number(data.healthSummary?.warningRacksCount ?? 0);
    const hot = Number(data.temperatureSummary?.overheatedRacksCount ?? 0);
    const activeAlerts = Number(data.incidentSummary?.activeAlertsCount ?? 0);
    const worstRack = data.problemAreas?.mostProblematicRack ?? 'не определена';
    const trendRisk = data.trendSummary?.temperature?.direction === 'up'
      ? 'Температурная динамика растет, поэтому требуется контроль охлаждения в ближайшем цикле наблюдения.'
      : 'Температурная динамика не показывает резкого роста, но проблемные стойки требуют проверки.';

    return {
      source: 'fallback',
      generatedAt: new Date().toISOString(),
      diagnostics,
      summary: `По выбранному отчету выявлено ${critical} критичных стоек и ${warning} стоек с предупреждениями. Наиболее проблемная зона: ${worstRack}. ${data.periodDataSource ?? 'Сводка построена по агрегированным данным мониторинга.'}`,
      keyFindings: [
        `Средний индекс состояния: ${data.healthSummary?.averageHealthScore ?? 'нет данных'}.`,
        `Активные инциденты: ${activeAlerts}, критичные инциденты: ${data.incidentSummary?.criticalAlertsCount ?? 0}.`,
        `Стоек с перегревом: ${hot}, пиковая температура: ${data.temperatureSummary?.peakTemperature ?? 'нет данных'} °C.`,
        `Стоек с перегрузкой питания: ${data.powerSummary?.overloadedRacksCount ?? 0}.`,
        `Проблемная зона для первичной проверки: ${worstRack}.`,
      ],
      possibleCauses: [
        hot > 0 ? 'Вероятна локальная нехватка охлаждения или высокая плотность оборудования в части стоек.' : 'Явных признаков массового перегрева по агрегированным данным нет.',
        Number(data.powerSummary?.overloadedRacksCount ?? 0) > 0 ? 'Повышенное энергопотребление может быть связано с неравномерным распределением нагрузки по PDU.' : 'Нагрузка по питанию выглядит контролируемой.',
        activeAlerts > 0 ? 'Активные инциденты могут усиливать риск деградации состояния стоек.' : 'Активные инциденты не являются ключевым фактором по текущему отчету.',
        'Ограниченный резерв свободных U может снижать гибкость аварийного перераспределения оборудования.',
      ],
      recommendations: data.analytics?.recommendations?.length
        ? data.analytics.recommendations
        : ['Проверить проблемные стойки, сверить питание и подтвердить нормальную работу охлаждения.'],
      priorityActions: [
        `Проверить стойку ${worstRack} и соседние стойки в той же зоне.`,
        'Сверить активные инциденты с фактическим состоянием оборудования.',
        'Проверить температуру, влажность и нагрузку PDU по проблемным стойкам.',
        'Зафиксировать результаты проверки и обновить план корректирующих действий для дежурной смены.',
      ],
      forecast: critical > 0 || hot > 0 ? `${trendRisk} Без корректирующих действий возможно увеличение числа предупреждений.` : 'При сохранении текущего режима состояние инфраструктуры выглядит стабильным.',
      confidenceNote: 'Сводка сформирована локальным fallback-алгоритмом на основе агрегированных метрик отчета, без обращения к Ollama.',
    };
  }

  private stringOrFallback(value: unknown, fallback: string) {
    return typeof value === 'string' && value.trim() ? value.trim() : fallback;
  }

  private listOrFallback(value: unknown, fallback: string[], period: ReportPeriod = 'last10m') {
    const modelItems = Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => this.cleanText(item.trim(), period))
      : [];
    const fallbackItems = fallback.map((item) => this.cleanText(item, period));
    const merged = [...modelItems, ...fallbackItems].filter((item, index, items) => items.indexOf(item) === index);
    return merged.slice(0, 6);
  }

  private round(value: number) {
    return Math.round(value * 10) / 10;
  }

  private diagnostics() {
    return {
      mode: this.configService.get<string>('AI_SUMMARY_MODE', 'ollama'),
      model: this.configService.get<string>('OLLAMA_MODEL', 'llama3.2:3b'),
      baseUrl: this.configService.get<string>('OLLAMA_BASE_URL', 'http://localhost:11434').replace(/\/$/, ''),
    };
  }

  private periodDataSource(period: ReportPeriod) {
    if (period === 'last10m') {
      return 'Период Последние 10 минут построен на текущих симулируемых метриках мониторинга.';
    }
    return `Период ${this.periodLabel(period)} построен на стабильном историческом демо-генераторе DCAnalytics для выбранного масштаба отчета.`;
  }

  private periodInterpretation(period: ReportPeriod, chartData: Record<string, Array<{ label: string; value: number }>>) {
    return {
      periodLabel: this.periodLabel(period),
      temperaturePoints: chartData.temperatureTrend?.length ?? 0,
      powerPoints: chartData.powerTrend?.length ?? 0,
      occupancyPoints: chartData.occupancyTrend?.length ?? 0,
      expectedMeaning: period === 'last10m'
        ? 'оперативная картина текущего состояния'
        : 'историческая аналитика на основе демо-генератора за выбранный период',
    };
  }

  private periodLabel(period: ReportPeriod) {
    return {
      last10m: 'Последние 10 минут',
      day: 'День',
      week: 'Неделя',
      month: 'Месяц',
    }[period];
  }

  private cleanText(value: string, period: ReportPeriod = 'last10m') {
    const periodLabel = this.periodLabel(period).toLowerCase();
    const normalized = period === 'last10m'
      ? value
      : value.replace(/в последние 10 минут/gi, `за период ${periodLabel}`).replace(/за последние 10 минут/gi, `за период ${periodLabel}`);

    return normalized
      .replace(/\boverheated\s+racks?\b/gi, 'перегретые стойки')
      .replace(/\boverheated\b/gi, 'перегретые')
      .replace(/\bracks?\b/gi, 'стойки')
      .replace(/\brack-?стойки\b/gi, 'стойки')
      .replace(/\btrend(?:s|ов|ы|ами|ах)?\b/gi, 'динамика')
      .replace(/\bpower\b/gi, 'питание')
      .replace(/\btemperature\b/gi, 'температура')
      .replace(/\btemperatur[аa]\b/gi, 'температура')
      .replace(/\btemp\b/gi, 'температура')
      .replace(/\bhumidity\b/gi, 'влажность')
      .replace(/\binspection\b/gi, 'проверка')
      .replace(/\broutine maintenance\b/gi, 'плановое обслуживание')
      .replace(/\bcorrective actions\b/gi, 'корректирующие действия')
      .replace(/\bperformance\b/gi, 'производительность')
      .replace(/\boverheating\b/gi, 'перегрев')
      .replace(/\bПDU\b/g, 'PDU')
      .replace(/\bPДУ\b/g, 'PDU')
      .replace(/\bпду\b/gi, 'PDU')
      .replace(/\bУПС\b/gi, 'UPS')
      .replace(/в последних 10 минутах/gi, period === 'last10m' ? 'за последние 10 минут' : `за период ${periodLabel}`)
      .replace(/температура достигло/gi, 'температура достигла')
      .replace(/влажность достигло/gi, 'влажность достигла')
      .replace(/питание достигло/gi, 'энергопотребление достигло')
      .replace(/температура превышает норму/gi, 'температура находится выше допустимого уровня')
      .replace(/,\s*что на [\d\s,.]+ ?кВт выше нормы/gi, '')
      .replace(/(\d+)\s+перегретая\s+стойка\b/gi, '$1 перегретые стойки')
      .replace(/(\d+)\s+перегретая\b/gi, '$1 перегретые')
      .replace(/(\d+)\s+перегретые\s+стойки\s+с\b/gi, '$1 перегретых стоек с')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
