<template>
  <main class="dashboard">
    <header class="topbar">
      <div>
        <h1>DCAnalytics</h1>
        <p>Мониторинг стоек, залов и этажей дата-центров</p>
      </div>
      <div class="topbar-actions">
        <span :class="{ running: simulation?.isRunning }">{{ simulation?.isRunning ? 'Симуляция запущена' : 'Симуляция остановлена' }}</span>
        <div class="refresh-meta">
          <span>Автообновление: 1 сек</span>
          <span>Последнее обновление: {{ lastUpdatedLabel }}</span>
        </div>
        <button @click="manualRefresh" :disabled="manualLoading">{{ manualLoading ? 'Обновление' : 'Обновить' }}</button>
      </div>
    </header>

    <section v-if="errorMessage" class="status-banner">
      {{ errorMessage }}
    </section>

    <DataCenterNavigator
      :data-centers="dataCenters"
      :selected-data-center-id="selectedDataCenterId"
      :selected-floor="selectedFloor"
      :data-center-problems="dataCenterProblems"
      :floor-problems="floorProblems"
      @select-data-center="selectDataCenter"
      @select-floor="selectFloor"
    />

    <div class="summary-title">Сводка выбранного ЦОД</div>
    <SummaryStrip :items="dataCenterSummaryItems" />

    <div class="summary-title">Сводка выбранного этажа</div>
    <SummaryStrip :items="floorSummaryItems" />

    <FloorMap
      :data-center-name="selectedDataCenter.name"
      :floor-name="`Этаж ${selectedFloor}`"
      :layout="selectedDataCenter.layout"
      :halls="floorHalls"
      :selected-hall-id="selectedHallId"
      @select-hall="selectHall"
    />

    <RackHealthPanel
      :racks="selectedHallRacks"
      :selected-hall-name="selectedHall?.name ?? 'Выбранный зал'"
      @select-rack="openRack"
    />

    <section class="chart-grid">
      <ChartCard title="Температура во времени" subtitle="Rack-03 · температура" :labels="temperatureLabels" :values="temperatureValues" color="#38bdf8" />
      <ChartCard title="Питание во времени" subtitle="Rack-03 · потребление" :labels="powerLabels" :values="powerValues" color="#22c55e" />
      <ChartCard title="Влажность во времени" subtitle="Rack-03 · влажность" :labels="humidityLabels" :values="humidityValues" color="#f59e0b" />
      <ChartCard title="Предупреждения по важности" subtitle="Активные события" :labels="alertLabels" :values="alertValues" color="#ef4444" type="bar" />
    </section>

    <section class="content-grid">
      <AlertsPanel :alerts="alerts" @resolve="resolveAlert" />
      <SimulationPanel
        :state="simulation"
        @start="runAction(simulationApi.start)"
        @normal="runNormalMode"
        @reset="runAction(simulationApi.reset)"
        @scenario="openScenarioTarget"
      />
    </section>

    <RackDetailModal :rack="selectedRack" @close="selectedRack = null" />
    <ScenarioTargetModal
      v-if="pendingScenario"
      :title="pendingScenario.label"
      :data-centers="dataCenters"
      :selected-data-center-id="scenarioDataCenterId"
      :halls="scenarioHalls"
      :selected-hall-id="scenarioHallId"
      :racks="scenarioRacks"
      :selected-rack-ids="scenarioRackIds"
      :all-selected="scenarioRacks.length > 0 && scenarioRackIds.length === scenarioRacks.length"
      @select-data-center="selectScenarioDataCenter"
      @select-hall="selectScenarioHall"
      @toggle-rack="toggleScenarioRack"
      @toggle-all-racks="toggleAllScenarioRacks"
      @confirm="confirmScenarioTarget"
      @cancel="pendingScenario = null"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { alertsApi } from '../api/alertsApi';
import { dashboardApi } from '../api/dashboardApi';
import { simulationApi } from '../api/simulationApi';
import { telemetryApi } from '../api/telemetryApi';
import AlertsPanel from '../components/AlertsPanel.vue';
import ChartCard from '../components/ChartCard.vue';
import DataCenterNavigator from '../components/DataCenterNavigator.vue';
import FloorMap from '../components/FloorMap.vue';
import RackDetailModal from '../components/RackDetailModal.vue';
import RackHealthPanel from '../components/RackHealthPanel.vue';
import ScenarioTargetModal from '../components/ScenarioTargetModal.vue';
import SimulationPanel from '../components/SimulationPanel.vue';
import SummaryStrip from '../components/SummaryStrip.vue';
import type { Alert } from '../types/alerts';
import type { DashboardSummary, RackHealth, RackSnapshot } from '../types/dashboard';
import type { ActiveSimulationScenario, SimulationState } from '../types/simulation';
import type { TelemetryPoint } from '../types/telemetry';
import type { DataCenterId, OperationalRack } from '../types/topology';
import { DATA_CENTERS, buildOperationalRacks, summarizeDataCenter, summarizeFloor } from '../utils/topology';

type DemoScenarioKey = 'overheat-rack' | 'cooling-failure' | 'power-overload' | 'high-humidity' | 'sensor-offline';

const dataCenters = DATA_CENTERS;
const selectedDataCenterId = ref<DataCenterId>('dc-1');
const selectedFloor = ref(1);
const selectedHallId = ref<string | null>(null);
const selectedRack = ref<OperationalRack | null>(null);
const pendingScenario = ref<{ key: DemoScenarioKey; label: string } | null>(null);
const scenarioDataCenterId = ref<DataCenterId>('dc-1');
const scenarioHallId = ref<string | null>(null);
const scenarioRackIds = ref<string[]>([]);

const summary = ref<DashboardSummary | null>(null);
const racks = ref<RackSnapshot[]>([]);
const health = ref<RackHealth[]>([]);
const alerts = ref<Alert[]>([]);
const simulation = ref<SimulationState | null>(null);
const temperatureHistory = ref<TelemetryPoint[]>([]);
const powerHistory = ref<TelemetryPoint[]>([]);
const humidityHistory = ref<TelemetryPoint[]>([]);
const manualLoading = ref(false);
const errorMessage = ref('');
const apiRetryAt = ref(0);
const lastUpdatedAt = ref<Date | null>(null);
let timer: number | undefined;

const selectedDataCenter = computed(() => dataCenters.find((item) => item.id === selectedDataCenterId.value) ?? dataCenters[0]);
const activeDemoRackIds = computed(() => activeScenarios.value.flatMap((scenario) => scenario.demoRackIds ?? []));
const hasActiveScenarioScope = computed(() => activeScenarios.value.length > 0);
const floorHalls = computed(() => buildOperationalRacks(selectedDataCenterId.value, selectedFloor.value, racks.value, health.value, alerts.value, activeDemoRackIds.value, hasActiveScenarioScope.value));
const selectedHall = computed(() => floorHalls.value.find((hall) => hall.id === selectedHallId.value) ?? floorHalls.value[0]);
const selectedHallRacks = computed(() => selectedHall.value?.racks ?? []);
const dataCenterSummary = computed(() => summarizeDataCenter(selectedDataCenter.value, floorHalls.value, racks.value, health.value));
const floorSummary = computed(() => summarizeFloor(`Этаж ${selectedFloor.value}`, floorHalls.value));
const dataCenterProblems = computed(() => {
  return Object.fromEntries(dataCenters.map((dataCenter) => {
    const halls = Array.from({ length: dataCenter.floors }, (_, index) => buildOperationalRacks(dataCenter.id, index + 1, racks.value, health.value, alerts.value, activeDemoRackIds.value, hasActiveScenarioScope.value)).flat();
    return [dataCenter.id, problemInfo(halls.flatMap((hall) => hall.racks))];
  }));
});
const floorProblems = computed(() => {
  return Object.fromEntries(Array.from({ length: selectedDataCenter.value.floors }, (_, index) => {
    const floor = index + 1;
    const halls = buildOperationalRacks(selectedDataCenterId.value, floor, racks.value, health.value, alerts.value, activeDemoRackIds.value, hasActiveScenarioScope.value);
    return [floor, problemInfo(halls.flatMap((hall) => hall.racks))];
  }));
});
const scenarioHalls = computed(() => {
  const dataCenter = dataCenters.find((item) => item.id === scenarioDataCenterId.value) ?? dataCenters[0];
  return Array.from({ length: dataCenter.floors }, (_, index) => {
    const floor = index + 1;
    return buildOperationalRacks(scenarioDataCenterId.value, floor, racks.value, health.value, alerts.value, activeDemoRackIds.value, hasActiveScenarioScope.value).map((hall) => ({
      ...hall,
      floorIdLabel: `Этаж ${floor}`,
    }));
  }).flat();
});
const scenarioSelectedHall = computed(() => scenarioHalls.value.find((hall) => hall.id === scenarioHallId.value) ?? scenarioHalls.value[0]);
const scenarioRacks = computed(() => scenarioSelectedHall.value?.racks ?? []);
const temperatureLabels = computed(() => labels(temperatureHistory.value));
const powerLabels = computed(() => labels(powerHistory.value));
const humidityLabels = computed(() => labels(humidityHistory.value));
const temperatureValues = computed(() => values(temperatureHistory.value));
const powerValues = computed(() => values(powerHistory.value));
const humidityValues = computed(() => values(humidityHistory.value));
const alertLabels = computed(() => ['Инфо', 'Предупреждение', 'Критично']);
const lastUpdatedLabel = computed(() => lastUpdatedAt.value ? lastUpdatedAt.value.toLocaleTimeString() : 'нет данных');
const activeScenarios = computed(() => parseActiveScenarios(simulation.value?.activeScenario));
const alertValues = computed(() => [
  alerts.value.filter((alert) => alert.severity === 'Info').length,
  alerts.value.filter((alert) => alert.severity === 'Warning').length,
  alerts.value.filter((alert) => alert.severity === 'Critical').length,
]);

const dataCenterSummaryItems = computed(() => [
  { label: 'ЦОД', value: dataCenterSummary.value.name },
  { label: 'Этажей', value: dataCenterSummary.value.floorsCount },
  { label: 'Залов', value: dataCenterSummary.value.hallsCount },
  { label: 'Стоек', value: dataCenterSummary.value.racksCount },
  { label: 'Критично', value: dataCenterSummary.value.criticalRacksCount, tone: dataCenterSummary.value.criticalRacksCount ? 'critical' : 'normal' },
  { label: 'Предупреждение', value: dataCenterSummary.value.warningRacksCount, tone: dataCenterSummary.value.warningRacksCount ? 'warning' : 'normal' },
  { label: 'Средняя температура', value: `${dataCenterSummary.value.averageTemperature} C` },
  { label: 'Питание', value: `${dataCenterSummary.value.totalPowerKw} kW` },
  { label: 'Среднее заполнение', value: `${dataCenterSummary.value.averageOccupancyPercent}%` },
] as const);

const floorSummaryItems = computed(() => [
  { label: 'Этаж', value: floorSummary.value.name },
  { label: 'Залов', value: floorSummary.value.hallsCount },
  { label: 'Стоек', value: floorSummary.value.racksCount },
  { label: 'Средняя температура', value: `${floorSummary.value.averageTemperature} C` },
  { label: 'Питание', value: `${floorSummary.value.totalPowerKw} kW` },
  { label: 'Проблемные стойки', value: floorSummary.value.problematicRacksCount, tone: floorSummary.value.problematicRacksCount ? 'warning' : 'normal' },
] as const);

watch(floorHalls, (halls) => {
  if (!halls.some((hall) => hall.id === selectedHallId.value)) {
    selectedHallId.value = halls[0]?.id ?? null;
  }
}, { immediate: true });

function selectDataCenter(id: DataCenterId) {
  selectedDataCenterId.value = id;
  selectedFloor.value = 1;
  selectedRack.value = null;
}

function selectFloor(floor: number) {
  selectedFloor.value = floor;
  selectedRack.value = null;
}

function selectHall(hallId: string) {
  selectedHallId.value = hallId;
  selectedRack.value = null;
}

function openRack(rack: OperationalRack) {
  selectedRack.value = rack;
}

function openScenarioTarget(scenario: DemoScenarioKey) {
  const labels: Record<DemoScenarioKey, string> = {
    'overheat-rack': 'Перегрев стойки',
    'cooling-failure': 'Отказ охлаждения',
    'power-overload': 'Перегрузка питания',
    'high-humidity': 'Скачок влажности',
    'sensor-offline': 'Датчик offline',
  };
  pendingScenario.value = { key: scenario, label: labels[scenario] };
  scenarioDataCenterId.value = selectedDataCenterId.value;
  scenarioHallId.value = floorHalls.value.find((hall) => hall.id === selectedHallId.value)?.id ?? scenarioHalls.value[0]?.id ?? null;
  scenarioRackIds.value = [];
}

function selectScenarioDataCenter(id: DataCenterId) {
  scenarioDataCenterId.value = id;
  scenarioHallId.value = scenarioHalls.value[0]?.id ?? null;
  scenarioRackIds.value = [];
}

function selectScenarioHall(id: string) {
  scenarioHallId.value = id;
  scenarioRackIds.value = [];
}

function toggleScenarioRack(id: string) {
  scenarioRackIds.value = scenarioRackIds.value.includes(id)
    ? scenarioRackIds.value.filter((rackId) => rackId !== id)
    : [...scenarioRackIds.value, id];
}

function toggleAllScenarioRacks() {
  scenarioRackIds.value = scenarioRackIds.value.length === scenarioRacks.value.length
    ? []
    : scenarioRacks.value.map((rack) => rack.id);
}

async function confirmScenarioTarget() {
  if (!pendingScenario.value || scenarioRackIds.value.length === 0) return;
  const selectedSourceRackIds = [...new Set(scenarioRacks.value
    .filter((rack) => scenarioRackIds.value.includes(rack.id))
    .map((rack) => rack.sourceRackId))];
  const targets = {
    rackIds: selectedSourceRackIds,
    demoRackIds: scenarioRackIds.value,
  };
  const scenario = pendingScenario.value.key;
  pendingScenario.value = null;

  const actions: Record<DemoScenarioKey, () => Promise<SimulationState>> = {
    'overheat-rack': () => simulationApi.overheatRack(targets),
    'cooling-failure': () => simulationApi.coolingFailure(targets),
    'power-overload': () => simulationApi.powerOverload(targets),
    'high-humidity': () => simulationApi.highHumidity(targets),
    'sensor-offline': () => simulationApi.sensorOffline(targets),
  };

  await runAction(actions[scenario]);
}

async function runNormalMode() {
  pendingScenario.value = null;
  scenarioRackIds.value = [];
  await runAction(simulationApi.normalOperation);
}

function problemInfo(rackList: OperationalRack[]) {
  return {
    count: rackList.filter((rack) => rack.status !== 'OK').length,
    criticalCount: rackList.filter((rack) => rack.status === 'CRITICAL').length,
  };
}

function parseActiveScenarios(value?: string | null): ActiveSimulationScenario[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as ActiveSimulationScenario[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function refresh(force = false) {
  if (!force && Date.now() < apiRetryAt.value) return;
  try {
    const [nextSummary, nextRacks, nextHealth, nextAlerts, nextSimulation, temp, power, humidity] = await Promise.all([
      dashboardApi.summary(),
      dashboardApi.racks(),
      dashboardApi.health(),
      alertsApi.active(),
      simulationApi.status(),
      telemetryApi.history('rack-03', 'Temperature'),
      telemetryApi.history('rack-03', 'PowerUsage'),
      telemetryApi.history('rack-03', 'Humidity'),
    ]);
    summary.value = nextSummary;
    racks.value = nextRacks;
    health.value = nextHealth;
    alerts.value = nextAlerts;
    simulation.value = nextSimulation;
    temperatureHistory.value = temp;
    powerHistory.value = power;
    humidityHistory.value = humidity;
    errorMessage.value = '';
    apiRetryAt.value = 0;
    lastUpdatedAt.value = new Date();
  } catch (error) {
    errorMessage.value = 'Backend недоступен: проверьте, что PostgreSQL и NestJS запущены.';
    apiRetryAt.value = Date.now() + 3_000;
    console.error(error);
  }
}

async function manualRefresh() {
  manualLoading.value = true;
  try {
    await refresh(true);
  } finally {
    manualLoading.value = false;
  }
}

async function runAction(action: () => Promise<SimulationState>) {
  try {
    simulation.value = await action();
    await refresh(true);
  } catch (error) {
    errorMessage.value = 'Не удалось выполнить сценарий: backend недоступен.';
    apiRetryAt.value = Date.now() + 3_000;
    console.error(error);
  }
}

async function resolveAlert(id: string) {
  await alertsApi.resolve(id);
  await refresh(true);
}

function labels(points: TelemetryPoint[]) {
  return points.map((point) => new Date(point.timestamp).toLocaleTimeString());
}

function values(points: TelemetryPoint[]) {
  return points.map((point) => point.value);
}

onMounted(() => {
  void refresh(true);
  timer = window.setInterval(refresh, 1_000);
});

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer);
});
</script>
