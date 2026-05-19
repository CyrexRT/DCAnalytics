<template>
  <section class="panel floor-panel">
    <div class="panel-title">
      <h2>План этажа</h2>
      <span>{{ dataCenterName }} · {{ floorName }}</span>
    </div>

    <Transition name="floor-fade" mode="out-in">
      <div :key="`${layout}-${floorName}`" class="floor-map" :class="layout">
        <div v-if="layout === 'square'" class="central-corridor horizontal">Центральный коридор</div>
        <div v-if="layout === 'square'" class="central-corridor vertical">Технический проход</div>

        <button
          v-for="hall in halls"
          :key="hall.id"
          class="hall-zone"
          :class="{
            selected: hall.id === selectedHallId,
            attention: hall.attentionCount > 0,
            critical: hall.criticalCount > 0,
          }"
          @click="$emit('selectHall', hall.id)"
        >
          <header>
            <strong>{{ hall.name }}</strong>
            <span>{{ hall.attentionCount }} требуют внимания</span>
          </header>
          <div class="hall-metrics">
            <span>{{ hall.racksCount }} стоек</span>
            <span>{{ hall.averageTemperature }} C</span>
            <span>{{ hall.totalPowerKw }} kW</span>
            <span>{{ hall.occupancyPercent }}% занято</span>
          </div>
        </button>
      </div>
    </Transition>
  </section>
</template>

<script setup lang="ts">
import type { HallSummary } from '../types/topology';

defineProps<{
  dataCenterName: string;
  floorName: string;
  layout: 'square' | 'long';
  halls: HallSummary[];
  selectedHallId: string | null;
}>();

defineEmits<{
  selectHall: [hallId: string];
}>();
</script>

<style scoped>
.floor-panel {
  margin-bottom: 14px;
}

.floor-map {
  position: relative;
  display: grid;
  gap: 12px;
  min-height: 360px;
  padding: 16px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 8px;
  background: #0d1624;
}

.floor-map.square {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(150px, 1fr));
  gap: 28px;
}

.floor-map.long {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-rows: repeat(3, minmax(104px, 1fr));
  min-height: 430px;
  background:
    linear-gradient(90deg, transparent 0 48%, rgba(56, 189, 248, 0.08) 48% 52%, transparent 52%),
    #0d1624;
}

.central-corridor {
  position: absolute;
  z-index: 0;
  display: grid;
  place-items: center;
  color: rgba(148, 163, 184, 0.66);
  font-size: 12px;
  pointer-events: none;
}

.central-corridor.horizontal {
  top: calc(50% - 10px);
  left: 16px;
  right: 16px;
  height: 20px;
  border-top: 1px dashed rgba(148, 163, 184, 0.3);
  border-bottom: 1px dashed rgba(148, 163, 184, 0.3);
}

.central-corridor.vertical {
  top: 16px;
  bottom: 16px;
  left: calc(50% - 10px);
  width: 20px;
  writing-mode: vertical-rl;
  border-left: 1px dashed rgba(148, 163, 184, 0.3);
  border-right: 1px dashed rgba(148, 163, 184, 0.3);
}

.hall-zone {
  position: relative;
  z-index: 1;
  display: flex;
  min-height: 104px;
  flex-direction: column;
  justify-content: space-between;
  padding: 14px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 8px;
  background: #111c2d;
  text-align: left;
}

.hall-zone:hover,
.hall-zone.selected {
  filter: none;
  border-color: rgba(56, 189, 248, 0.7);
  background: #13243a;
}

.hall-zone.attention {
  border-color: rgba(245, 158, 11, 0.58);
}

.hall-zone.critical {
  border-color: rgba(239, 68, 68, 0.82);
  box-shadow: inset 0 0 0 1px rgba(239, 68, 68, 0.12);
}

.hall-zone.critical.selected,
.hall-zone.critical:hover {
  border-color: rgba(239, 68, 68, 0.95);
  background: #1a1722;
}

.hall-zone header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.hall-zone strong {
  color: var(--text);
  font-size: 15px;
}

.hall-zone header span {
  color: var(--muted);
  font-size: 12px;
}

.hall-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  color: var(--muted);
  font-size: 12px;
}

.hall-metrics span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.floor-fade-enter-active,
.floor-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.floor-fade-enter-from,
.floor-fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

@media (max-width: 980px) {
  .floor-map.long {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .floor-map.square,
  .floor-map.long {
    grid-template-columns: 1fr;
  }

  .central-corridor {
    display: none;
  }
}
</style>
