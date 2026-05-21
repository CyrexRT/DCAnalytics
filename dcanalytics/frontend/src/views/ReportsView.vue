<template>
  <main class="dashboard reports-page">
    <header class="report-header panel">
      <div>
        <p class="eyebrow">Аналитика инфраструктуры</p>
        <h1>Отчёты</h1>
        <p>Сводный отчёт по состоянию стоек, температуре, питанию, занятости и инцидентам.</p>
      </div>
      <div class="report-actions">
        <button @click="openReportBuilder" :disabled="loading">{{ loading ? 'Формирование' : 'Сформировать отчёт' }}</button>
        <button class="secondary-action" type="button" disabled title="Экспорт PDF будет добавлен позже">Экспорт PDF</button>
        <span class="pdf-hint">Экспорт PDF будет добавлен позже</span>
      </div>
    </header>

    <section v-if="errorMessage" class="status-banner">{{ errorMessage }}</section>

    <section v-if="report" class="report-meta panel">
      <div>
        <span>Период</span>
        <strong>{{ periodLabel(report.period) }}</strong>
      </div>
      <div>
        <span>Область</span>
        <strong>{{ appliedScopeLabel }}</strong>
      </div>
      <div>
        <span>Сформирован</span>
        <strong>{{ generatedAtLabel }}</strong>
      </div>
      <div>
        <span>Проблемная зона</span>
        <strong>{{ report.problemAreas.mostProblematicRack }}</strong>
      </div>
    </section>

    <section v-if="report" class="report-kpi-grid">
      <article v-for="item in summaryCards" :key="item.label" class="report-kpi panel">
        <span>{{ item.label }}</span>
        <strong>{{ item.value }}</strong>
        <small>{{ item.note }}</small>
      </article>
    </section>

    <section v-if="report" class="report-chart-grid">
      <ReportChart title="Температурная динамика" subtitle="Средние значения по выбранной области" :data="report.chartData.temperatureTrend" color="#38bdf8" unit=" °C" />
      <ReportChart title="Энергопотребление" subtitle="Стабильный демо-тренд нагрузки" :data="report.chartData.powerTrend" color="#22c55e" unit=" кВт" />
      <ReportChart title="Распределение стоек по состоянию" subtitle="Норма, предупреждение, критично" :data="report.chartData.rackStatusDistribution" color="#22c55e" type="pie" />
      <ReportChart title="Инциденты по критичности" subtitle="Активные предупреждения" :data="report.chartData.alertsBySeverity" color="#f59e0b" type="bar" />
      <ReportChart title="Занятость стоек" subtitle="Динамика заполнения 42U" :data="report.chartData.occupancyTrend" color="#a78bfa" unit="%" />
    </section>

    <section v-if="report" class="report-two-column">
      <article class="panel report-list">
        <div class="panel-title">
          <h2>Основные риски</h2>
          <span>{{ report.analytics.mainRisks.length }} пунктов</span>
        </div>
        <ol>
          <li v-for="risk in report.analytics.mainRisks" :key="risk">{{ risk }}</li>
        </ol>
      </article>

      <article class="panel report-list">
        <div class="panel-title">
          <h2>Рекомендации</h2>
          <span>Операционный план</span>
        </div>
        <ol>
          <li v-for="recommendation in report.analytics.recommendations" :key="recommendation">{{ recommendation }}</li>
        </ol>
      </article>
    </section>

    <section v-if="report" class="panel ai-report">
      <div class="ai-report-head">
        <div>
          <h2>ИИ-анализ отчёта</h2>
          <p v-if="!aiSummary && !aiLoading">Сформируйте отчёт, затем запустите ИИ-анализ.</p>
          <p v-if="aiLoading">Анализируем данные через локальную модель...</p>
        </div>
        <div class="ai-report-actions">
          <span v-if="aiSummary" :class="['ai-source-badge', aiSummary.source]">{{ aiSummary.source === 'ollama' ? 'Ollama' : 'Локальная сводка' }}</span>
          <button type="button" :disabled="aiLoading" @click="generateAiSummary">{{ aiLoading ? 'Формирование' : 'Сформировать ИИ-сводку' }}</button>
        </div>
      </div>

      <p v-if="aiSummary?.diagnostics" class="ai-diagnostics">
        Режим: {{ aiSummary.diagnostics.mode }} · Модель: {{ aiSummary.diagnostics.model }} · API: {{ aiSummary.diagnostics.baseUrl }}<template v-if="aiSummary.diagnostics.fallbackReason"> · Причина fallback: {{ aiSummary.diagnostics.fallbackReason }}</template>
      </p>

      <p v-if="aiError" class="ai-error">Если ИИ-сводку сформировать не удалось, попробуйте ещё раз.</p>

      <div v-if="aiSummary" class="ai-summary-grid">
        <article>
          <h3>Краткое резюме</h3>
          <p>{{ aiSummary.summary }}</p>
        </article>
        <article>
          <h3>Ключевые наблюдения</h3>
          <ul>
            <li v-for="item in aiSummary.keyFindings" :key="item">{{ item }}</li>
          </ul>
        </article>
        <article>
          <h3>Возможные причины</h3>
          <ul>
            <li v-for="item in aiSummary.possibleCauses" :key="item">{{ item }}</li>
          </ul>
        </article>
        <article>
          <h3>Рекомендации</h3>
          <ul>
            <li v-for="item in aiSummary.recommendations" :key="item">{{ item }}</li>
          </ul>
        </article>
        <article>
          <h3>Приоритетные действия</h3>
          <ul>
            <li v-for="item in aiSummary.priorityActions" :key="item">{{ item }}</li>
          </ul>
        </article>
        <article>
          <h3>Прогноз</h3>
          <p>{{ aiSummary.forecast }}</p>
        </article>
        <article class="ai-confidence">
          <h3>Примечание по достоверности</h3>
          <p>{{ aiSummary.confidenceNote }}</p>
        </article>
      </div>
    </section>

    <section v-if="report" class="panel problematic-table-panel">
      <div class="panel-title">
        <h2>Проблемные стойки</h2>
        <span>{{ report.analytics.problematicRacks.length }} записей</span>
      </div>
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Стойка</th>
              <th>ЦОД</th>
              <th>Этаж</th>
              <th>Зал</th>
              <th>Индекс</th>
              <th>Статус</th>
              <th>Температура</th>
              <th>Питание</th>
              <th>Занятость</th>
              <th>Основной риск</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="rack in report.analytics.problematicRacks" :key="rack.rackName" @click="selectedRack = rack">
              <td>{{ rack.rackName }}</td>
              <td>{{ rack.dataCenterName }}</td>
              <td>{{ rack.floorName }}</td>
              <td>{{ rack.hallName }}</td>
              <td>{{ rack.healthScore }}/100</td>
              <td><span :class="['status-pill', rack.status.toLowerCase()]">{{ statusLabel(rack.status) }}</span></td>
              <td>{{ rack.temperature }} °C</td>
              <td>{{ rack.powerUsage }} кВт</td>
              <td>{{ rack.usedUnits }}/{{ rack.totalUnits }}U</td>
              <td>{{ riskLabel(rack.mainRisk) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <Teleport to="body">
      <div v-if="builderOpen" class="modal-backdrop" @click.self="closeReportBuilder">
        <section class="report-builder-modal" role="dialog" aria-modal="true">
          <header>
            <div>
              <h2>Формирование отчёта</h2>
              <p>Выберите период и уровень детализации отчёта.</p>
            </div>
            <button class="secondary-action" type="button" @click="closeReportBuilder">Закрыть</button>
          </header>

          <div class="builder-fields">
            <label>
              <span>Период</span>
              <select v-model="draft.period">
                <option value="last10m">Последние 10 минут</option>
                <option value="day">День</option>
                <option value="week">Неделя</option>
                <option value="month">Месяц</option>
              </select>
            </label>

            <label>
              <span>Уровень детализации</span>
              <select v-model="draft.level">
                <option value="all">Все ЦОДы</option>
                <option value="dataCenter">Конкретный ЦОД</option>
                <option value="floor">Конкретный этаж</option>
                <option value="hall">Конкретный зал</option>
                <option value="rack">Конкретная стойка</option>
              </select>
            </label>

            <label v-if="showDataCenterSelector">
              <span>ЦОД</span>
              <select v-model="draft.dataCenterId">
                <option value="dc-1">ЦОД-1</option>
                <option value="dc-2">ЦОД-2</option>
              </select>
            </label>

            <label v-if="showFloorSelector">
              <span>Этаж</span>
              <select v-model="draft.floor">
                <option v-for="floor in draftFloors" :key="floor" :value="floor">Этаж {{ floor }}</option>
              </select>
            </label>

            <label v-if="showHallSelector">
              <span>Зал</span>
              <select v-model="draft.hall">
                <option v-for="hall in draftHalls" :key="hall" :value="hall">Зал {{ hall }}</option>
              </select>
            </label>

            <label v-if="showRackSelector">
              <span>Стойка</span>
              <select v-model="draft.rack">
                <option v-for="rack in draftRacks" :key="rack" :value="rack">{{ rack }}</option>
              </select>
            </label>
          </div>

          <article class="builder-preview">
            <h3>Параметры отчёта</h3>
            <p>Период: {{ periodLabel(draft.period) }}</p>
            <p>Область: {{ draftScopeLabel }}</p>
          </article>

          <footer>
            <button class="secondary-action" type="button" @click="closeReportBuilder">Отмена</button>
            <button type="button" @click="confirmReportBuilder">Сформировать</button>
          </footer>
        </section>
      </div>
    </Teleport>

    <Teleport to="body">
      <div v-if="selectedRack" class="modal-backdrop" @click.self="selectedRack = null">
        <section class="rack-modal report-rack-modal" role="dialog" aria-modal="true">
          <header>
            <div>
              <h2>{{ selectedRack.rackName }}</h2>
              <p>{{ selectedRack.dataCenterName }} · {{ selectedRack.floorName }} · {{ selectedRack.hallName }}</p>
            </div>
            <button @click="selectedRack = null">Закрыть</button>
          </header>
          <div class="modal-grid">
            <article class="modal-section">
              <h3>Состояние</h3>
              <dl>
                <div><dt>Индекс</dt><dd>{{ selectedRack.healthScore }}/100</dd></div>
                <div><dt>Статус</dt><dd>{{ statusLabel(selectedRack.status) }}</dd></div>
                <div><dt>Основной риск</dt><dd>{{ riskLabel(selectedRack.mainRisk) }}</dd></div>
                <div><dt>Рекомендация</dt><dd>{{ selectedRack.recommendation }}</dd></div>
              </dl>
            </article>
            <article class="modal-section">
              <h3>Метрики</h3>
              <dl>
                <div><dt>Температура</dt><dd>{{ selectedRack.temperature }} °C</dd></div>
                <div><dt>Влажность</dt><dd>{{ selectedRack.humidity }}%</dd></div>
                <div><dt>Питание</dt><dd>{{ selectedRack.powerUsage }} кВт</dd></div>
                <div><dt>Занятость</dt><dd>{{ selectedRack.occupancyPercent }}%</dd></div>
              </dl>
            </article>
          </div>
        </section>
      </div>
    </Teleport>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { aiAnalyticsApi } from '../api/aiAnalyticsApi';
import { reportsApi } from '../api/reportsApi';
import ReportChart from '../components/ReportChart.vue';
import type { AiSummary } from '../types/aiAnalytics';
import type { ProblematicRackReport, ReportAnalytics, ReportPeriod, ReportRackStatus, ReportScope } from '../types/reports';

type ReportLevel = 'all' | 'dataCenter' | 'floor' | 'hall' | 'rack';

type ReportSelection = {
  period: ReportPeriod;
  level: ReportLevel;
  dataCenterId: 'dc-1' | 'dc-2';
  floor: number;
  hall: number;
  rack: string;
};

const defaultSelection: ReportSelection = {
  period: 'last10m',
  level: 'all',
  dataCenterId: 'dc-1',
  floor: 1,
  hall: 1,
  rack: 'ЦОД-1-1.1.01',
};

const builderOpen = ref(false);
const draft = reactive<ReportSelection>({ ...defaultSelection });
const appliedSelection = ref<ReportSelection>({ ...defaultSelection });
const report = ref<ReportAnalytics | null>(null);
const aiSummary = ref<AiSummary | null>(null);
const selectedRack = ref<ProblematicRackReport | null>(null);
const loading = ref(false);
const aiLoading = ref(false);
const errorMessage = ref('');
const aiError = ref(false);

const showDataCenterSelector = computed(() => draft.level !== 'all');
const showFloorSelector = computed(() => draft.level === 'floor' || draft.level === 'hall' || draft.level === 'rack');
const showHallSelector = computed(() => draft.level === 'hall' || draft.level === 'rack');
const showRackSelector = computed(() => draft.level === 'rack');
const draftFloors = computed(() => draft.dataCenterId === 'dc-2' ? [1, 2] : [1, 2, 3]);
const draftHalls = computed(() => Array.from({ length: draft.dataCenterId === 'dc-2' ? 12 : 4 }, (_, index) => index + 1));
const draftRacks = computed(() => {
  const count = draft.dataCenterId === 'dc-2' ? 4 : 6;
  const name = dataCenterName(draft.dataCenterId);
  return Array.from({ length: count }, (_, index) => `${name}-${draft.floor}.${draft.hall}.${String(index + 1).padStart(2, '0')}`);
});
const generatedAtLabel = computed(() => report.value ? new Date(report.value.generatedAt).toLocaleString('ru-RU') : 'нет данных');
const appliedScopeLabel = computed(() => selectionLabel(appliedSelection.value));
const draftScopeLabel = computed(() => selectionLabel(draft));

const summaryCards = computed(() => {
  if (!report.value) return [];
  return [
    { label: 'Всего стоек', value: report.value.infrastructureSummary.totalRacks, note: `${report.value.infrastructureSummary.totalHalls} залов` },
    { label: 'Средний индекс состояния', value: `${report.value.healthSummary.averageHealthScore}/100`, note: `минимум ${report.value.healthSummary.worstHealthScore}` },
    { label: 'Критичные стойки', value: report.value.healthSummary.criticalRacksCount, note: 'требуют реакции' },
    { label: 'Требуют внимания', value: report.value.healthSummary.warningRacksCount, note: 'предупреждения' },
    { label: 'Средняя температура', value: `${report.value.temperatureSummary.averageTemperature} °C`, note: `мин. ${report.value.temperatureSummary.minTemperature} °C` },
    { label: 'Пиковая температура', value: `${report.value.temperatureSummary.peakTemperature} °C`, note: `${report.value.temperatureSummary.overheatedRacksCount} перегревов` },
    { label: 'Общая мощность', value: `${report.value.powerSummary.totalPowerUsage} кВт`, note: `пик ${report.value.powerSummary.peakPowerUsage} кВт` },
    { label: 'Занятость U', value: `${report.value.infrastructureSummary.averageOccupancyPercent}%`, note: `${report.value.infrastructureSummary.usedUnits}/${report.value.infrastructureSummary.totalUnits}U` },
  ];
});

watch(() => draft.dataCenterId, () => {
  draft.floor = 1;
  draft.hall = 1;
  draft.rack = draftRacks.value[0];
});

watch([() => draft.floor, () => draft.hall], () => {
  draft.rack = draftRacks.value[0];
});

function openReportBuilder() {
  Object.assign(draft, appliedSelection.value);
  builderOpen.value = true;
}

function closeReportBuilder() {
  builderOpen.value = false;
}

async function confirmReportBuilder() {
  appliedSelection.value = { ...draft, rack: showRackSelector.value ? draft.rack : draftRacks.value[0] };
  builderOpen.value = false;
  await generateReport(appliedSelection.value);
}

async function generateReport(selection: ReportSelection) {
  loading.value = true;
  try {
    const params = toReportParams(selection);
    report.value = await reportsApi.analytics(params);
    aiSummary.value = null;
    aiError.value = false;
    errorMessage.value = '';
  } catch (error) {
    errorMessage.value = 'Не удалось сформировать отчёт: проверьте, что backend и PostgreSQL запущены.';
    console.error(error);
  } finally {
    loading.value = false;
  }
}

async function generateAiSummary() {
  if (!report.value) return;
  aiLoading.value = true;
  aiError.value = false;
  try {
    const params = toReportParams(appliedSelection.value);
    aiSummary.value = await aiAnalyticsApi.summary({
      period: report.value.period,
      scope: report.value.scope,
      reportData: report.value,
      dataCenterId: params.dataCenterId,
      floorId: params.floorId,
      hallId: params.hallId,
      rackId: params.rackName,
    });
  } catch (error) {
    aiError.value = true;
    console.error(error);
  } finally {
    aiLoading.value = false;
  }
}

function toReportParams(selection: ReportSelection) {
  const scope = reportScope(selection);
  const dataCenterId = selection.level === 'all' ? undefined : selection.dataCenterId;
  const floorId = showLevel(selection.level, 'floor') ? `${selection.dataCenterId}-f${selection.floor}` : undefined;
  const hallId = showLevel(selection.level, 'hall') ? `${selection.dataCenterId}-f${selection.floor}-h${selection.hall}` : undefined;
  const rackName = selection.level === 'rack' ? selection.rack : undefined;
  return { period: selection.period, scope, dataCenterId, floorId, hallId, rackName };
}

function reportScope(selection: ReportSelection): ReportScope {
  if (selection.level === 'all') return 'all';
  if (selection.level === 'dataCenter') return selection.dataCenterId === 'dc-2' ? 'dc2' : 'dc1';
  if (selection.level === 'floor') return 'currentFloor';
  if (selection.level === 'hall') return 'currentHall';
  return 'currentRack';
}

function showLevel(level: ReportLevel, target: 'floor' | 'hall') {
  if (target === 'floor') return level === 'floor' || level === 'hall' || level === 'rack';
  return level === 'hall' || level === 'rack';
}

function selectionLabel(selection: ReportSelection) {
  if (selection.level === 'all') return 'Все ЦОДы';
  const parts = [dataCenterName(selection.dataCenterId)];
  if (showLevel(selection.level, 'floor')) parts.push(`Этаж ${selection.floor}`);
  if (showLevel(selection.level, 'hall')) parts.push(`Зал ${selection.hall}`);
  if (selection.level === 'rack') parts.push(selection.rack);
  return parts.join(' / ');
}

function dataCenterName(id: 'dc-1' | 'dc-2') {
  return id === 'dc-2' ? 'ЦОД-2' : 'ЦОД-1';
}

function periodLabel(value: ReportPeriod) {
  return {
    last10m: 'Последние 10 минут',
    day: 'День',
    week: 'Неделя',
    month: 'Месяц',
  }[value];
}

function statusLabel(status: ReportRackStatus) {
  return {
    OK: 'Норма',
    WARNING: 'Предупреждение',
    CRITICAL: 'Критично',
  }[status];
}

function riskLabel(risk: string) {
  const labels: Record<string, string> = {
    NONE: 'Существенных рисков нет',
    TEMPERATURE_ABOVE_NORMAL: 'Температура выше нормы',
    POWER_OVERLOAD: 'Перегрузка питания',
    HUMIDITY_SPIKE: 'Скачок влажности',
    ACTIVE_ALERTS: 'Активные инциденты',
    RACK_OCCUPANCY_OVERLOAD: 'Высокая занятость 42U',
    OPERATOR_ATTENTION_REQUIRED: 'Требуется внимание оператора',
  };
  return labels[risk] ?? 'Требуется проверка';
}

onMounted(() => {
  void generateReport(appliedSelection.value);
});
</script>
