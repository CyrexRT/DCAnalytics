<template>
  <section class="panel chart-panel">
    <div class="panel-title">
      <h2>{{ title }}</h2>
      <span>{{ subtitle }}</span>
    </div>
    <div ref="chartEl" class="report-chart"></div>
  </section>
</template>

<script setup lang="ts">
import * as echarts from 'echarts';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ReportPoint } from '../types/reports';

const props = defineProps<{
  title: string;
  subtitle: string;
  data: ReportPoint[];
  color: string;
  type?: 'line' | 'bar' | 'pie';
  unit?: string;
}>();

const chartEl = ref<HTMLDivElement | null>(null);
let chart: echarts.ECharts | null = null;

function render() {
  if (!chartEl.value) return;
  if (!chart) chart = echarts.init(chartEl.value);
  const labels = props.data.map((item) => item.label);
  const values = props.data.map((item) => item.value);
  const isPie = props.type === 'pie';
  chart.setOption({
    color: [props.color, '#f59e0b', '#ef4444', '#22c55e', '#a78bfa'],
    grid: isPie ? undefined : { left: 42, right: 18, top: 18, bottom: 30 },
    tooltip: {
      trigger: isPie ? 'item' : 'axis',
      backgroundColor: '#0f172a',
      borderColor: '#334155',
      textStyle: { color: '#e5e7eb' },
      valueFormatter: (value: unknown) => `${value}${props.unit ?? ''}`,
    },
    xAxis: isPie ? undefined : { type: 'category', data: labels, axisLabel: { color: '#94a3b8' }, axisLine: { lineStyle: { color: '#334155' } } },
    yAxis: isPie ? undefined : { type: 'value', axisLabel: { color: '#94a3b8' }, splitLine: { lineStyle: { color: '#243244' } } },
    series: [{
      data: isPie ? props.data.map((item) => ({ name: item.label, value: item.value })) : values,
      type: props.type ?? 'line',
      radius: isPie ? ['48%', '72%'] : undefined,
      smooth: true,
      symbol: 'circle',
      symbolSize: 5,
      itemStyle: { color: isPie ? undefined : props.color },
      lineStyle: { color: props.color, width: 3 },
      areaStyle: !isPie && props.type !== 'bar' ? { color: `${props.color}22` } : undefined,
      label: isPie ? { color: '#cbd5e1', formatter: '{b}: {c}' } : undefined,
    }],
  });
}

function resize() {
  chart?.resize();
}

onMounted(() => {
  render();
  window.addEventListener('resize', resize);
});

watch(() => [props.data, props.color, props.type], render, { deep: true });

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize);
  chart?.dispose();
  chart = null;
});
</script>

<style scoped>
.report-chart {
  width: 100%;
  height: 250px;
}
</style>
