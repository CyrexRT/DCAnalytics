<template>
  <section class="panel">
    <div class="panel-title">
      <h2>Панель демонстрации</h2>
      <span>Дашборд обновляется каждую секунду</span>
    </div>
    <div class="sim-status">
      <span :class="{ running: state?.isRunning }">{{ state?.isRunning ? 'Запущена' : 'Остановлена' }}</span>
      <span v-if="activeScenarios.length === 0">Нормальный режим</span>
      <span v-for="scenario in activeScenarios" :key="scenario.type">
        {{ scenarioLabel(scenario.type) }} · {{ scenario.rackIds.length }} стоек
      </span>
      <span>Интервал {{ state?.telemetryIntervalSeconds ?? 1 }} с</span>
      <span>{{ state?.lastGeneratedAt ? new Date(state.lastGeneratedAt).toLocaleTimeString() : 'Нет данных' }}</span>
    </div>
    <div class="sim-actions">
      <button class="start" @click="$emit('start')">Запустить симуляцию</button>
      <button class="normal" @click="$emit('normal')">Нормальный режим</button>
      <button @click="$emit('scenario', 'overheat-rack')">Перегрев стойки</button>
      <button @click="$emit('scenario', 'cooling-failure')">Отказ охлаждения</button>
      <button @click="$emit('scenario', 'power-overload')">Перегрузка питания</button>
      <button @click="$emit('scenario', 'high-humidity')">Скачок влажности</button>
      <button @click="$emit('scenario', 'sensor-offline')">Датчик offline</button>
      <button class="secondary" @click="$emit('reset')">Сбросить симуляцию</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { SimulationState } from '../types/simulation';
import type { ActiveSimulationScenario } from '../types/simulation';

export type DemoScenarioKey = 'overheat-rack' | 'cooling-failure' | 'power-overload' | 'high-humidity' | 'sensor-offline';

const props = defineProps<{ state: SimulationState | null }>();
defineEmits<{
  start: [];
  normal: [];
  reset: [];
  scenario: [scenario: DemoScenarioKey];
}>();

const activeScenarios = computed(() => parseActiveScenarios(props.state?.activeScenario));

function scenarioLabel(scenario?: string | null) {
  const labels: Record<string, string> = {
    'normal-operation': 'Нормальный режим',
    'overheat-rack': 'Перегрев стойки',
    'cooling-failure': 'Отказ охлаждения',
    'power-drop': 'Просадка питания',
    'power-overload': 'Перегрузка питания',
    'high-humidity': 'Скачок влажности',
    'sensor-offline': 'Датчик offline',
    'ups-failover': 'Переход на ИБП',
  };
  return labels[scenario ?? 'normal-operation'] ?? 'Нормальный режим';
}

function parseActiveScenarios(value?: string | null): ActiveSimulationScenario[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as ActiveSimulationScenario[];
    if (Array.isArray(parsed)) return parsed;
  } catch {
    return [{ type: value, rackIds: [], step: 0 }];
  }
  return [];
}
</script>

<style scoped>
.sim-status,
.sim-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.sim-status {
  margin-bottom: 16px;
}

.sim-status span {
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--muted);
  background: #111827;
}

.sim-status .running {
  color: #86efac;
  border-color: rgba(34, 197, 94, 0.45);
}

.start {
  background: #2563eb;
}

.secondary {
  background: #334155;
}

.normal {
  background: #15803d;
}
</style>
