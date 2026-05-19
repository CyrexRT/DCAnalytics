<template>
  <Teleport to="body">
    <div class="modal-backdrop" @click.self="$emit('cancel')">
      <section class="scenario-modal" role="dialog" aria-modal="true">
        <header>
          <div>
            <h2>{{ title }}</h2>
            <p>Выберите область применения сценария</p>
          </div>
          <button class="secondary" @click="$emit('cancel')">Закрыть</button>
        </header>

        <div class="step">
          <h3>1. Какой ЦОД?</h3>
          <div class="choice-row">
            <button
              v-for="dc in dataCenters"
              :key="dc.id"
              :class="{ active: dc.id === selectedDataCenterId }"
              @click="$emit('selectDataCenter', dc.id)"
            >
              {{ dc.name }}
            </button>
          </div>
        </div>

        <div class="step">
          <h3>2. Какой зал?</h3>
          <div class="hall-choice-grid">
            <button
              v-for="hall in halls"
              :key="hall.id"
              :class="{ active: hall.id === selectedHallId, attention: hall.attentionCount > 0, critical: hall.criticalCount > 0 }"
              @click="$emit('selectHall', hall.id)"
            >
              <strong>{{ hall.floorIdLabel }} · {{ hall.name }}</strong>
              <span>{{ hall.racksCount }} стоек · {{ hall.attentionCount }} требуют внимания</span>
            </button>
          </div>
        </div>

        <div class="step">
          <div class="step-title">
            <h3>3. Какие стойки?</h3>
            <button class="secondary" @click="$emit('toggleAllRacks')">{{ allSelected ? 'Снять выбор' : 'Выбрать все' }}</button>
          </div>
          <div class="rack-choice-grid">
            <button
              v-for="rack in racks"
              :key="rack.id"
              :class="{ active: selectedRackIds.includes(rack.id), critical: rack.status === 'CRITICAL', warning: rack.status === 'WARNING' }"
              @click="$emit('toggleRack', rack.id)"
            >
              <strong>{{ rack.name }}</strong>
              <span>{{ statusLabel(rack.status) }} · {{ rack.usedUnits }}/42U</span>
            </button>
          </div>
        </div>

        <footer>
          <span>Выбрано стоек: {{ selectedRackIds.length }}</span>
          <button class="secondary" @click="$emit('cancel')">Отмена</button>
          <button :disabled="selectedRackIds.length === 0" @click="$emit('confirm')">Запустить сценарий</button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import type { RackHealthStatus } from '../types/dashboard';
import type { DataCenterConfig, DataCenterId, HallSummary, OperationalRack } from '../types/topology';

defineProps<{
  title: string;
  dataCenters: DataCenterConfig[];
  selectedDataCenterId: DataCenterId;
  halls: Array<HallSummary & { floorIdLabel: string }>;
  selectedHallId: string | null;
  racks: OperationalRack[];
  selectedRackIds: string[];
  allSelected: boolean;
}>();

defineEmits<{
  selectDataCenter: [id: DataCenterId];
  selectHall: [id: string];
  toggleRack: [id: string];
  toggleAllRacks: [];
  confirm: [];
  cancel: [];
}>();

function statusLabel(status: RackHealthStatus) {
  return {
    OK: 'Норма',
    WARNING: 'Предупреждение',
    CRITICAL: 'Критично',
  }[status];
}
</script>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(2, 6, 23, 0.72);
}

.scenario-modal {
  width: min(1040px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #0f172a;
  box-shadow: 0 18px 70px rgba(0, 0, 0, 0.45);
}

.scenario-modal > header,
.step-title,
.scenario-modal footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

h2,
h3,
p {
  margin: 0;
}

header p,
footer span {
  margin-top: 6px;
  color: var(--muted);
}

.step {
  margin-top: 16px;
}

.step h3 {
  margin-bottom: 10px;
  font-size: 15px;
}

.choice-row,
.hall-choice-grid,
.rack-choice-grid {
  display: grid;
  gap: 8px;
}

.choice-row {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.hall-choice-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.rack-choice-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.choice-row button,
.hall-choice-grid button,
.rack-choice-grid button {
  min-height: 48px;
  border: 1px solid var(--border);
  color: var(--muted);
  background: #111c2d;
  text-align: left;
}

.choice-row button.active,
.hall-choice-grid button.active,
.rack-choice-grid button.active {
  color: #f8fafc;
  border-color: rgba(56, 189, 248, 0.78);
  background: #13243a;
}

.hall-choice-grid button,
.rack-choice-grid button {
  display: grid;
  gap: 6px;
}

.hall-choice-grid strong,
.rack-choice-grid strong {
  color: var(--text);
}

.hall-choice-grid span,
.rack-choice-grid span {
  font-size: 12px;
}

.attention,
.warning {
  border-color: rgba(245, 158, 11, 0.72) !important;
}

.critical {
  border-color: rgba(239, 68, 68, 0.85) !important;
}

.secondary {
  background: #334155;
}

footer {
  margin-top: 18px;
}

@media (max-width: 860px) {
  .choice-row,
  .hall-choice-grid,
  .rack-choice-grid {
    grid-template-columns: 1fr;
  }
}
</style>
