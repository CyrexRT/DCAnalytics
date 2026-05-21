<template>
  <div>
    <nav class="app-nav">
      <div class="app-nav-inner">
        <strong>DCAnalytics</strong>
        <div>
          <button :class="{ active: activeView === 'dashboard' }" @click="activeView = 'dashboard'">Дашборд</button>
          <button :class="{ active: activeView === 'reports' }" @click="activeView = 'reports'">Отчёты</button>
        </div>
      </div>
    </nav>
    <DashboardView v-if="activeView === 'dashboard'" />
    <ReportsView v-else />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import DashboardView from './views/DashboardView.vue';
import ReportsView from './views/ReportsView.vue';

const activeView = ref<'dashboard' | 'reports'>('dashboard');
</script>
