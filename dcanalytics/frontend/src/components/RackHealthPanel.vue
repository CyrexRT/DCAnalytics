<template>
  <section class="panel health-panel">
    <div class="panel-title">
      <h2>Индекс состояния стоек</h2>
      <span>{{ selectedHallName }}</span>
    </div>
    <div class="compact-rack-grid">
      <button
        v-for="rack in racks"
        :key="rack.id"
        class="compact-rack-card"
        :class="rack.status.toLowerCase()"
        @click="$emit('selectRack', rack)"
      >
        <header>
          <strong>{{ rack.name }}</strong>
          <span>{{ statusLabel(rack.status) }}</span>
        </header>
        <div class="score-line">
          <b>Индекс: {{ rack.healthScore }}/100</b>
          <i>{{ rack.densityLabel }}</i>
        </div>
        <div class="score-bar"><span :style="{ width: `${rack.healthScore}%` }"></span></div>
        <div class="rack-metrics">
          <span>{{ rack.temperature }} C</span>
          <span>{{ rack.powerKw }} kW</span>
          <span>{{ rack.humidity }}%</span>
          <span>{{ rack.usedUnits }}/42U</span>
        </div>
        <footer>
          <span>Основной риск: {{ riskLabel(rack.mainRisk) }}</span>
          <span>Рекомендация: {{ recommendationLabel(rack.recommendation) }}</span>
        </footer>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { RackHealthStatus } from '../types/dashboard';
import type { OperationalRack } from '../types/topology';

defineProps<{
  racks: OperationalRack[];
  selectedHallName: string;
}>();

defineEmits<{
  selectRack: [rack: OperationalRack];
}>();

function statusLabel(status: RackHealthStatus) {
  return {
    OK: 'Норма',
    WARNING: 'Предупреждение',
    CRITICAL: 'Критично',
  }[status];
}

function riskLabel(risk: string) {
  const labels: Record<string, string> = {
    NONE: 'рисков нет',
    TEMPERATURE_ABOVE_NORMAL: 'температура выше нормы',
    POWER_OVERLOAD: 'перегрузка питания',
    HUMIDITY_SPIKE: 'скачок влажности',
    SENSOR_OFFLINE: 'датчик offline',
    ACTIVE_ALERTS: 'активные предупреждения',
    DOOR_OPEN: 'открыта дверь стойки',
    BACKUP_POWER_UNAVAILABLE: 'резервное питание недоступно',
    RACK_OCCUPANCY_OVERLOAD: 'перегруженная стойка',
  };
  return labels[risk] ?? 'требуется внимание';
}

function recommendationLabel(recommendation: string) {
  const labels: Record<string, string> = {
    NO_ACTION_REQUIRED: 'действия не требуются',
    CHECK_COOLING: 'проверьте охлаждение',
    CHECK_PDU_LOAD: 'проверьте нагрузку PDU',
    CHECK_HUMIDITY_CONTROL: 'проверьте влажность',
    CHECK_SENSOR_CONNECTION: 'проверьте датчик',
    CHECK_RACK_DOOR: 'проверьте дверь стойки',
    CHECK_BACKUP_POWER: 'проверьте резервное питание',
    REDISTRIBUTE_UNITS: 'перераспределите оборудование',
    OPERATOR_ATTENTION_REQUIRED: 'требуется оператор',
    REVIEW_ACTIVE_ALERTS: 'проверьте предупреждения',
  };
  return labels[recommendation] ?? 'требуется внимание оператора';
}
</script>

<style scoped>
.health-panel {
  margin-bottom: 14px;
}

.compact-rack-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.compact-rack-card {
  min-height: 176px;
  padding: 12px;
  border: 1px solid rgba(34, 197, 94, 0.34);
  border-radius: 8px;
  background: #111c2d;
  text-align: left;
}

.compact-rack-card:hover {
  filter: none;
  border-color: rgba(56, 189, 248, 0.62);
}

.compact-rack-card header,
.score-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.compact-rack-card strong {
  overflow: hidden;
  color: var(--text);
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.compact-rack-card header span {
  padding: 3px 7px;
  border-radius: 999px;
  color: #bbf7d0;
  background: rgba(34, 197, 94, 0.14);
  font-size: 11px;
  font-weight: 700;
}

.score-line {
  margin-top: 12px;
}

.score-line b {
  color: var(--text);
  font-size: 13px;
}

.score-line i {
  color: var(--muted);
  font-size: 11px;
  font-style: normal;
}

.score-bar {
  height: 5px;
  margin: 10px 0 12px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
}

.score-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: #22c55e;
}

.rack-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  color: var(--muted);
  font-size: 12px;
}

footer {
  display: grid;
  gap: 4px;
  margin-top: 12px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.3;
}

.warning {
  border-color: rgba(245, 158, 11, 0.62);
}

.warning header span {
  color: #fde68a;
  background: rgba(245, 158, 11, 0.15);
}

.warning .score-bar span {
  background: #f59e0b;
}

.critical {
  border-color: rgba(239, 68, 68, 0.72);
  background: #1c1720;
}

.critical header span {
  color: #fecaca;
  background: rgba(239, 68, 68, 0.17);
}

.critical .score-bar span {
  background: #ef4444;
}

@media (max-width: 1180px) {
  .compact-rack-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .compact-rack-grid,
  .rack-metrics {
    grid-template-columns: 1fr;
  }
}
</style>
