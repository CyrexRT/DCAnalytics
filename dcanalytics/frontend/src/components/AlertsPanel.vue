<template>
  <section class="panel">
    <div class="panel-title">
      <h2>Активные предупреждения</h2>
      <span>{{ alerts.length }} открыто</span>
    </div>
    <div class="alert-list">
      <article v-for="alert in alerts" :key="alert.id" class="alert-row" :class="alert.severity.toLowerCase()">
        <div>
          <strong>{{ severityLabel(alert.severity) }}</strong>
          <p>{{ alert.message }}</p>
          <small>{{ alert.device?.name ?? alert.deviceId }} · {{ new Date(alert.createdAt).toLocaleTimeString() }}</small>
        </div>
        <button @click="$emit('resolve', alert.id)">Закрыть</button>
      </article>
      <div v-if="alerts.length === 0" class="empty">Активных предупреждений нет</div>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { Alert } from '../types/alerts';

defineProps<{ alerts: Alert[] }>();
defineEmits<{ resolve: [id: string] }>();

function severityLabel(severity: string) {
  const labels: Record<string, string> = {
    Info: 'Инфо',
    Warning: 'Предупреждение',
    Critical: 'Критично',
  };
  return labels[severity] ?? severity;
}
</script>

<style scoped>
.alert-list {
  display: grid;
  gap: 10px;
}

.alert-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #121a25;
}

.alert-row p {
  margin: 5px 0;
  color: var(--text);
}

.alert-row small {
  color: var(--muted);
}

.critical {
  border-color: rgba(248, 113, 113, 0.9);
  background: #22090d;
  animation: criticalPulse 1.15s ease-in-out infinite;
}

.warning {
  border-color: rgba(245, 158, 11, 0.65);
}

.empty {
  padding: 24px;
  color: var(--muted);
  text-align: center;
}

@keyframes criticalPulse {
  0%,
  100% {
    background: #1a070a;
    box-shadow: 0 0 0 rgba(127, 29, 29, 0);
  }

  50% {
    background: #3a0b12;
    box-shadow: 0 0 18px rgba(127, 29, 29, 0.55);
  }
}
</style>
