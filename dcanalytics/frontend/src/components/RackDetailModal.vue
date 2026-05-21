<template>
  <Teleport to="body">
    <div v-if="rack" class="modal-backdrop" @click.self="$emit('close')">
      <section class="rack-modal" role="dialog" aria-modal="true">
        <header>
          <div>
            <h2>{{ rack.name }}</h2>
            <p>{{ rack.dataCenterName }} · {{ rack.floorName }} · {{ rack.hallName }}</p>
          </div>
          <button @click="$emit('close')">Закрыть</button>
        </header>

        <div class="modal-grid">
          <article class="modal-section">
            <h3>Состояние</h3>
            <dl>
              <div><dt>Статус</dt><dd>{{ statusLabel(rack.status) }}</dd></div>
              <div><dt>Индекс</dt><dd>{{ rack.healthScore }}/100</dd></div>
              <div><dt>Основной риск</dt><dd>{{ riskLabel(rack.mainRisk) }}</dd></div>
              <div><dt>Рекомендация</dt><dd>{{ recommendationLabel(rack.recommendation) }}</dd></div>
              <div><dt>Последнее обновление</dt><dd>{{ lastUpdated }}</dd></div>
            </dl>
          </article>

          <article class="modal-section">
            <h3>Телеметрия</h3>
            <dl>
              <div><dt>Температура</dt><dd>{{ rack.temperature }} C</dd></div>
              <div><dt>Влажность</dt><dd>{{ rack.humidity }}%</dd></div>
              <div><dt>Питание</dt><dd>{{ rack.powerKw }} kW</dd></div>
              <div><dt>Дверь</dt><dd>{{ rack.doorOpen ? 'открыта' : 'закрыта' }}</dd></div>
              <div><dt>Резервное питание</dt><dd>{{ rack.backupPowerAvailable ? 'доступно' : 'недоступно' }}</dd></div>
            </dl>
          </article>

          <article class="modal-section">
            <h3>Заполнение 42U</h3>
            <dl>
              <div><dt>Всего</dt><dd>{{ rack.totalUnits }}U</dd></div>
              <div><dt>Занято</dt><dd>{{ rack.usedUnits }} / 42U</dd></div>
              <div><dt>Свободно</dt><dd>{{ rack.freeUnits }}U</dd></div>
              <div><dt>Заполнение</dt><dd>{{ rack.occupancyPercent }}%</dd></div>
              <div><dt>Плотность</dt><dd>{{ rack.densityLabel }}</dd></div>
            </dl>
          </article>

          <article class="modal-section">
            <h3>Активные предупреждения</h3>
            <div v-if="rack.activeAlerts.length" class="alert-mini-list">
              <p v-for="alert in rack.activeAlerts" :key="alert.id">{{ severityLabel(alert.severity) }} · {{ alert.message }}</p>
            </div>
            <p v-else class="muted">Активных предупреждений нет</p>
          </article>
        </div>

        <article class="ai-section">
          <div class="rack-ai-head">
            <div>
              <h3>ИИ-сводка</h3>
              <p v-if="!aiSummary && !aiLoading">Сформируйте адресную сводку по выбранной стойке.</p>
              <p v-if="aiLoading">Анализируем стойку через локальную модель...</p>
            </div>
            <div class="rack-ai-actions">
              <span v-if="aiSummary" :class="['ai-source-badge', aiSummary.source]">{{ aiSummary.source === 'ollama' ? 'Ollama' : 'Локальная сводка' }}</span>
              <button type="button" :disabled="aiLoading" @click="generateRackSummary">{{ aiLoading ? 'Формирование' : 'Сформировать ИИ-сводку' }}</button>
            </div>
          </div>

          <p v-if="aiError" class="ai-error">Если ИИ-сводку сформировать не удалось, попробуйте ещё раз.</p>

          <div v-if="aiSummary" class="rack-ai-grid">
            <article>
              <h4>Краткое резюме</h4>
              <p>{{ aiSummary.summary }}</p>
            </article>
            <article>
              <h4>Ключевые наблюдения</h4>
              <ul>
                <li v-for="item in aiSummary.keyFindings" :key="item">{{ item }}</li>
              </ul>
            </article>
            <article>
              <h4>Рекомендации</h4>
              <ul>
                <li v-for="item in aiSummary.recommendations" :key="item">{{ item }}</li>
              </ul>
            </article>
            <article>
              <h4>Приоритетные действия</h4>
              <ul>
                <li v-for="item in aiSummary.priorityActions" :key="item">{{ item }}</li>
              </ul>
            </article>
            <article class="rack-ai-wide">
              <h4>Прогноз</h4>
              <p>{{ aiSummary.forecast }}</p>
            </article>
          </div>
        </article>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { aiAnalyticsApi } from '../api/aiAnalyticsApi';
import type { AiSummary } from '../types/aiAnalytics';
import type { RackHealthStatus } from '../types/dashboard';
import type { OperationalRack } from '../types/topology';

const props = defineProps<{ rack: OperationalRack | null }>();
defineEmits<{ close: [] }>();

const aiSummary = ref<AiSummary | null>(null);
const aiLoading = ref(false);
const aiError = ref(false);
const lastUpdated = computed(() => props.rack?.lastUpdatedAt ? new Date(props.rack.lastUpdatedAt).toLocaleTimeString() : 'нет данных');

watch(() => props.rack?.id, () => {
  aiSummary.value = null;
  aiError.value = false;
});

async function generateRackSummary() {
  if (!props.rack) return;
  aiLoading.value = true;
  aiError.value = false;
  try {
    aiSummary.value = await aiAnalyticsApi.summary({
      period: 'last10m',
      scope: 'currentRack',
      dataCenterId: props.rack.dataCenterId,
      floorId: props.rack.floorId,
      hallId: props.rack.hallId,
      rackId: props.rack.name,
      reportData: buildRackReportData(props.rack),
    });
  } catch (error) {
    aiError.value = true;
    console.error(error);
  } finally {
    aiLoading.value = false;
  }
}

function buildRackReportData(rack: OperationalRack) {
  const isCritical = rack.status === 'CRITICAL';
  const isWarning = rack.status === 'WARNING';
  const activeAlertsCount = rack.activeAlerts.length;
  const criticalAlertsCount = rack.activeAlerts.filter((alert) => alert.severity === 'Critical').length;
  const warningAlertsCount = rack.activeAlerts.filter((alert) => alert.severity === 'Warning').length;

  return {
    period: 'last10m' as const,
    scope: 'currentRack' as const,
    generatedAt: new Date().toISOString(),
    infrastructureSummary: {
      totalDataCenters: 1,
      totalFloors: 1,
      totalHalls: 1,
      totalRacks: 1,
      totalUnits: rack.totalUnits,
      usedUnits: rack.usedUnits,
      freeUnits: rack.freeUnits,
      averageOccupancyPercent: rack.occupancyPercent,
    },
    healthSummary: {
      normalRacksCount: rack.status === 'OK' ? 1 : 0,
      warningRacksCount: isWarning ? 1 : 0,
      criticalRacksCount: isCritical ? 1 : 0,
      averageHealthScore: rack.healthScore,
      worstHealthScore: rack.healthScore,
    },
    temperatureSummary: {
      averageTemperature: rack.temperature,
      peakTemperature: rack.temperature,
      minTemperature: rack.temperature,
      overheatedRacksCount: rack.temperature >= 30 ? 1 : 0,
    },
    humiditySummary: {
      averageHumidity: rack.humidity,
      peakHumidity: rack.humidity,
      humidityWarningsCount: rack.humidity >= 65 ? 1 : 0,
    },
    powerSummary: {
      totalPowerUsage: rack.powerKw,
      peakPowerUsage: rack.powerKw,
      averagePowerPerRack: rack.powerKw,
      overloadedRacksCount: rack.powerKw >= 8 ? 1 : 0,
    },
    incidentSummary: {
      activeAlertsCount,
      criticalAlertsCount,
      warningAlertsCount,
      resolvedAlertsCount: 0,
    },
    problemAreas: {
      mostProblematicDataCenter: rack.dataCenterName,
      mostProblematicFloor: rack.floorName,
      mostProblematicHall: rack.hallName,
      mostProblematicRack: rack.name,
    },
    analytics: {
      mainRisks: [riskLabel(rack.mainRisk), ...rack.activeAlerts.map((alert) => alert.message)].filter(Boolean),
      recommendations: [recommendationLabel(rack.recommendation)],
      problematicRacks: [{
        rackName: rack.name,
        dataCenterName: rack.dataCenterName,
        floorName: rack.floorName,
        hallName: rack.hallName,
        healthScore: rack.healthScore,
        status: rack.status,
        temperature: rack.temperature,
        humidity: rack.humidity,
        powerUsage: rack.powerKw,
        usedUnits: rack.usedUnits,
        totalUnits: rack.totalUnits,
        occupancyPercent: rack.occupancyPercent,
        mainRisk: rack.mainRisk,
        recommendation: recommendationLabel(rack.recommendation),
      }],
    },
    chartData: {
      temperatureTrend: [{ label: 'сейчас', value: rack.temperature }],
      powerTrend: [{ label: 'сейчас', value: rack.powerKw }],
      alertsBySeverity: [
        { label: 'Инфо', value: activeAlertsCount - criticalAlertsCount - warningAlertsCount },
        { label: 'Предупреждение', value: warningAlertsCount },
        { label: 'Критично', value: criticalAlertsCount },
      ],
      rackStatusDistribution: [
        { label: 'Норма', value: rack.status === 'OK' ? 1 : 0 },
        { label: 'Предупреждение', value: isWarning ? 1 : 0 },
        { label: 'Критично', value: isCritical ? 1 : 0 },
      ],
      occupancyTrend: [{ label: 'сейчас', value: rack.occupancyPercent }],
    },
  };
}

function statusLabel(status: RackHealthStatus) {
  return {
    OK: 'Норма',
    WARNING: 'Предупреждение',
    CRITICAL: 'Критично',
  }[status];
}

function severityLabel(severity: string) {
  return {
    Info: 'Инфо',
    Warning: 'Предупреждение',
    Critical: 'Критично',
  }[severity] ?? severity;
}

function riskLabel(risk: string) {
  const labels: Record<string, string> = {
    NONE: 'Существенных рисков нет',
    TEMPERATURE_ABOVE_NORMAL: 'Температура выше нормы',
    POWER_OVERLOAD: 'Перегрузка питания',
    HUMIDITY_SPIKE: 'Скачок влажности',
    SENSOR_OFFLINE: 'Датчик offline',
    ACTIVE_ALERTS: 'Активные предупреждения',
    DOOR_OPEN: 'Открыта дверь стойки',
    BACKUP_POWER_UNAVAILABLE: 'Резервное питание недоступно',
    RACK_OCCUPANCY_OVERLOAD: 'Перегруженная стойка',
  };
  return labels[risk] ?? 'Требуется внимание оператора';
}

function recommendationLabel(recommendation: string) {
  const labels: Record<string, string> = {
    NO_ACTION_REQUIRED: 'Действия не требуются',
    CHECK_COOLING: 'Проверьте охлаждение в зоне стойки',
    CHECK_PDU_LOAD: 'Проверьте нагрузку на PDU',
    CHECK_HUMIDITY_CONTROL: 'Проверьте контур влажности',
    CHECK_SENSOR_CONNECTION: 'Проверьте подключение датчика',
    CHECK_RACK_DOOR: 'Проверьте дверь стойки',
    CHECK_BACKUP_POWER: 'Проверьте резервное питание',
    REDISTRIBUTE_UNITS: 'Перераспределите оборудование по стойкам',
    OPERATOR_ATTENTION_REQUIRED: 'Требуется внимание оператора',
    REVIEW_ACTIVE_ALERTS: 'Проверьте активные предупреждения',
  };
  return labels[recommendation] ?? 'Требуется внимание оператора';
}
</script>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(2, 6, 23, 0.72);
}

.rack-modal {
  width: min(980px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #0f172a;
  box-shadow: 0 18px 70px rgba(0, 0, 0, 0.45);
}

.rack-modal > header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

h2,
h3,
p,
dl,
dd {
  margin: 0;
}

h2 {
  font-size: 22px;
}

header p,
.muted {
  margin-top: 6px;
  color: var(--muted);
}

.modal-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.modal-section,
.ai-section {
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #111c2d;
}

h3 {
  margin-bottom: 12px;
  font-size: 15px;
}

dl {
  display: grid;
  gap: 9px;
}

dl div {
  display: flex;
  justify-content: space-between;
  gap: 14px;
}

dt {
  color: var(--muted);
}

dd {
  color: var(--text);
  text-align: right;
}

.alert-mini-list {
  display: grid;
  gap: 8px;
  color: var(--text);
  font-size: 13px;
}

.ai-section {
  margin-top: 12px;
}

.ai-section p {
  color: var(--muted);
}

.rack-ai-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.rack-ai-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}

.rack-ai-actions button {
  min-height: 34px;
}

.ai-source-badge {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  color: var(--muted);
  background: #0f172a;
  font-size: 12px;
  font-weight: 800;
}

.ai-source-badge.ollama {
  color: #bfdbfe;
  border-color: rgba(59, 130, 246, 0.45);
  background: rgba(37, 99, 235, 0.12);
}

.ai-source-badge.fallback {
  color: #fde68a;
  border-color: rgba(245, 158, 11, 0.45);
  background: rgba(120, 53, 15, 0.16);
}

.ai-error {
  margin-top: 10px;
  color: #fecaca !important;
}

.rack-ai-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.rack-ai-grid article {
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #0f172a;
}

.rack-ai-grid h4,
.rack-ai-grid p,
.rack-ai-grid ul {
  margin: 0;
}

.rack-ai-grid h4 {
  margin-bottom: 8px;
  font-size: 13px;
}

.rack-ai-grid p,
.rack-ai-grid li {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.55;
}

.rack-ai-grid ul {
  display: grid;
  gap: 6px;
  padding-left: 18px;
}

.rack-ai-wide {
  grid-column: 1 / -1;
}

@media (max-width: 760px) {
  .modal-grid,
  .rack-ai-grid {
    grid-template-columns: 1fr;
  }

  .rack-ai-head {
    align-items: stretch;
    flex-direction: column;
  }

  .rack-ai-wide {
    grid-column: auto;
  }
}
</style>
