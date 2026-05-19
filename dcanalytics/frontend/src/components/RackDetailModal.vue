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
          <h3>ИИ-сводка</h3>
          <p>Модуль локальной аналитики Ollama будет добавлен позже.</p>
        </article>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { RackHealthStatus } from '../types/dashboard';
import type { OperationalRack } from '../types/topology';

const props = defineProps<{ rack: OperationalRack | null }>();
defineEmits<{ close: [] }>();

const lastUpdated = computed(() => props.rack?.lastUpdatedAt ? new Date(props.rack.lastUpdatedAt).toLocaleTimeString() : 'нет данных');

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

@media (max-width: 760px) {
  .modal-grid {
    grid-template-columns: 1fr;
  }
}
</style>
