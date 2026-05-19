<template>
  <section class="panel">
    <div class="panel-title">
      <h2>Rack Heatmap</h2>
      <span>3x4 data hall view</span>
    </div>
    <div class="rack-grid">
      <RackCard v-for="rack in racks" :key="rack.id" :rack="rack" />
    </div>
  </section>
</template>

<script setup lang="ts">
import RackCard from './RackCard.vue';
import type { RackSnapshot } from '../types/dashboard';

defineProps<{ racks: RackSnapshot[] }>();
</script>

<style scoped>
.rack-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 980px) {
  .rack-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .rack-grid {
    grid-template-columns: 1fr;
  }
}
</style>
