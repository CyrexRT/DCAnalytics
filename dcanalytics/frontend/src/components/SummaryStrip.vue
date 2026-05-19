<template>
  <section class="summary-strip">
    <article v-for="item in items" :key="item.label" class="summary-item" :class="item.tone">
      <span>{{ item.label }}</span>
      <strong>{{ item.value }}</strong>
    </article>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  items: ReadonlyArray<{
    label: string;
    value: string | number;
    tone?: 'normal' | 'warning' | 'critical';
  }>;
}>();
</script>

<style scoped>
.summary-strip {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 14px;
}

.summary-item {
  min-height: 76px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
}

.summary-item span,
.summary-item strong {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary-item span {
  color: var(--muted);
  font-size: 12px;
}

.summary-item strong {
  margin-top: 10px;
  color: var(--text);
  font-size: 19px;
}

.warning {
  border-color: rgba(245, 158, 11, 0.5);
}

.critical {
  border-color: rgba(239, 68, 68, 0.6);
}

@media (max-width: 1180px) {
  .summary-strip {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .summary-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
