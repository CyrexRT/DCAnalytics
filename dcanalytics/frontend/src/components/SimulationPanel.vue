<template>
  <section class="panel">
    <div class="panel-title">
      <h2>Simulation Control</h2>
      <span>Dashboard refreshes every 15 seconds</span>
    </div>
    <div class="sim-status">
      <span :class="{ running: state?.isRunning }">{{ state?.isRunning ? 'Running' : 'Stopped' }}</span>
      <span>{{ state?.activeScenario ?? 'normal' }}</span>
      <span>{{ state?.telemetryIntervalSeconds ?? 1 }}s interval</span>
      <span>{{ state?.lastGeneratedAt ? new Date(state.lastGeneratedAt).toLocaleTimeString() : 'No tick yet' }}</span>
    </div>
    <div class="sim-actions">
      <button @click="$emit('start')">Start Simulation</button>
      <button @click="$emit('stop')">Stop Simulation</button>
      <button class="secondary" @click="$emit('reset')">Reset to Normal</button>
      <button @click="$emit('overheat')">Overheat Rack-03</button>
      <button @click="$emit('cooling')">Cooling Failure</button>
      <button @click="$emit('power')">Power Drop</button>
      <button @click="$emit('humidity')">High Humidity</button>
      <button @click="$emit('offline')">Sensor Offline Rack-07</button>
      <button @click="$emit('upsFailover')">UPS Failover Rack-07</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { SimulationState } from '../types/simulation';

defineProps<{ state: SimulationState | null }>();
defineEmits<{
  start: [];
  stop: [];
  reset: [];
  overheat: [];
  cooling: [];
  power: [];
  humidity: [];
  offline: [];
  upsFailover: [];
}>();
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

.secondary {
  background: #334155;
}
</style>
