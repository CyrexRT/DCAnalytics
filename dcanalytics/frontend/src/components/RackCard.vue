<template>
  <article class="rack-card" :class="rack.status.toLowerCase()">
    <header>
      <strong>{{ rack.name }}</strong>
      <span>{{ statusLabel }}</span>
    </header>
    <div class="metrics">
      <div class="metric">
        <strong>{{ rack.currentTemperature }} C</strong>
        <span>Температура</span>
      </div>
      <div class="metric">
        <strong>{{ rack.currentPowerKw }} kW</strong>
        <span>Питание</span>
      </div>
      <div class="metric">
        <strong>{{ rack.currentHumidity }}%</strong>
        <span>Влажность</span>
      </div>
    </div>
    <footer>{{ formattedLastSeen }}</footer>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { RackSnapshot } from '../types/dashboard';

const props = defineProps<{ rack: RackSnapshot }>();

const formattedLastSeen = computed(() => {
  if (!props.rack.lastSeenAt) return 'Телеметрии пока нет';
  return `Обновлено ${new Date(props.rack.lastSeenAt).toLocaleTimeString()}`;
});

const statusLabel = computed(() => {
  const labels: Record<string, string> = {
    Normal: 'Норма',
    Warning: 'Предупреждение',
    Critical: 'Критично',
    Offline: 'Offline',
  };
  return labels[props.rack.status];
});
</script>

<style scoped>
.rack-card {
  min-height: 124px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #121a25;
}

header,
.metrics {
  gap: 8px;
}

header {
  display: flex;
  justify-content: space-between;
}

header strong {
  font-size: 15px;
}

header span {
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 12px;
  background: rgba(148, 163, 184, 0.14);
}

.metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 18px 0 14px;
}

.metric {
  min-width: 0;
}

.metric strong,
.metric span {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metric strong {
  color: var(--text);
  font-weight: 650;
}

.metric span {
  margin-top: 6px;
  color: var(--muted);
  font-size: 11px;
}

footer {
  color: var(--muted);
  font-size: 12px;
}

.normal {
  border-color: rgba(34, 197, 94, 0.35);
}

.warning {
  border-color: rgba(245, 158, 11, 0.8);
  background: rgba(245, 158, 11, 0.1);
}

.critical {
  border-color: rgba(239, 68, 68, 0.9);
  background: rgba(239, 68, 68, 0.12);
}

.offline {
  opacity: 0.68;
  background: #151922;
}
</style>
