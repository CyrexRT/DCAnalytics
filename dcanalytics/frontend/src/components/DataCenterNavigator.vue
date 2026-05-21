<template>
  <section class="panel navigation-panel">
    <div class="selector-row">
      <div>
        <span class="selector-label">Дата-центр</span>
        <div class="segmented">
          <button
            v-for="dc in dataCenters"
            :key="dc.id"
            :class="[{ active: dc.id === selectedDataCenterId }, problemClass(dataCenterProblems[dc.id])]"
            @click="$emit('selectDataCenter', dc.id)"
          >
            {{ dc.name }}
            <span v-if="dataCenterProblems[dc.id]?.count" class="problem-badge">{{ dataCenterProblems[dc.id].count }}</span>
          </button>
        </div>
      </div>
      <div>
        <span class="selector-label">Этаж</span>
        <div class="segmented">
          <button
            v-for="floor in floors"
            :key="floor"
            :class="[{ active: floor === selectedFloor }, problemClass(floorProblems[floor])]"
            @click="$emit('selectFloor', floor)"
          >
            Этаж {{ floor }}
            <span v-if="floorProblems[floor]?.count" class="problem-badge">{{ floorProblems[floor].count }}</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { DataCenterConfig, DataCenterId } from '../types/topology';

type ProblemInfo = {
  count: number;
  criticalCount: number;
};

const props = defineProps<{
  dataCenters: DataCenterConfig[];
  selectedDataCenterId: DataCenterId;
  selectedFloor: number;
  dataCenterProblems: Record<string, ProblemInfo>;
  floorProblems: Record<number, ProblemInfo>;
}>();

defineEmits<{
  selectDataCenter: [id: DataCenterId];
  selectFloor: [floor: number];
}>();

const selectedConfig = computed(() => props.dataCenters.find((item) => item.id === props.selectedDataCenterId) ?? props.dataCenters[0]);
const floors = computed(() => Array.from({ length: selectedConfig.value.floors }, (_, index) => index + 1));

function problemClass(problem?: ProblemInfo) {
  if (!problem?.count) return '';
  return problem.criticalCount > 0 ? 'has-critical' : 'has-warning';
}
</script>

<style scoped>
.navigation-panel {
  margin-bottom: 14px;
}

.selector-row {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
}

.selector-label {
  display: block;
  margin-bottom: 8px;
  color: var(--muted);
  font-size: 12px;
}

.segmented {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.segmented button {
  position: relative;
  min-height: 40px;
  padding: 0 18px;
  border: 1px solid var(--border);
  color: var(--muted);
  background: #0e1726;
}

.segmented button.active {
  color: #f8fafc;
  border-color: rgba(56, 189, 248, 0.72);
  background: #1d4ed8;
}

.segmented button.has-warning {
  border-color: rgba(245, 158, 11, 0.78);
  box-shadow: inset 0 0 0 1px rgba(245, 158, 11, 0.12);
}

.segmented button.has-critical {
  border-color: rgba(239, 68, 68, 0.82);
  box-shadow: inset 0 0 0 1px rgba(239, 68, 68, 0.14);
}

.segmented button.active.has-warning {
  border-color: rgba(245, 158, 11, 0.9);
}

.segmented button.active.has-critical {
  border-color: rgba(239, 68, 68, 0.96);
}

.problem-badge {
  position: absolute;
  top: -8px;
  right: -8px;
  display: grid;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  place-items: center;
  border: 1px solid rgba(15, 23, 42, 0.9);
  border-radius: 999px;
  color: #111827;
  background: #f59e0b;
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
}

.has-critical .problem-badge {
  color: #f8fafc;
  background: #ef4444;
}
</style>
