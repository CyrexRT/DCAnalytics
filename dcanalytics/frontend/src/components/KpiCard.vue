<template>
  <section class="kpi-card" :class="tone">
    <span>{{ label }}</span>
    <strong>{{ value }}</strong>
    <small>{{ hint }}</small>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  label: string;
  value: string | number;
  hint: string;
  tone?: 'normal' | 'warning' | 'critical';
}>();
</script>

<style scoped>
.kpi-card {
  min-height: 112px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
}

.kpi-card span,
.kpi-card small {
  color: var(--muted);
  font-size: 13px;
}

.kpi-card strong {
  display: block;
  margin: 10px 0 8px;
  font-size: 30px;
  font-weight: 700;
  color: var(--text);
}

.warning {
  border-color: rgba(245, 158, 11, 0.45);
}

.critical {
  border-color: rgba(239, 68, 68, 0.55);
}
</style>
