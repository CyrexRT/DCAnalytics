<template>
  <section class="panel chart-panel">
    <div class="panel-title">
      <h2>{{ title }}</h2>
      <span>{{ subtitle }}</span>
    </div>
    <div ref="chartEl" class="chart"></div>
  </section>
</template>

<script setup lang="ts">
import * as echarts from 'echarts';
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{
  title: string;
  subtitle: string;
  labels: string[];
  values: number[];
  color: string;
  type?: 'line' | 'bar';
}>();

const chartEl = ref<HTMLDivElement | null>(null);
let chart: echarts.ECharts | null = null;

function render() {
  if (!chartEl.value) return;
  if (!chart) chart = echarts.init(chartEl.value);
  chart.setOption({
    grid: { left: 36, right: 18, top: 18, bottom: 28 },
    tooltip: { trigger: 'axis', backgroundColor: '#0f172a', borderColor: '#334155', textStyle: { color: '#e5e7eb' } },
    xAxis: { type: 'category', data: props.labels, axisLabel: { color: '#94a3b8' }, axisLine: { lineStyle: { color: '#334155' } } },
    yAxis: { type: 'value', axisLabel: { color: '#94a3b8' }, splitLine: { lineStyle: { color: '#243244' } } },
    series: [{
      data: props.values,
      type: props.type ?? 'line',
      smooth: true,
      symbol: 'circle',
      symbolSize: 5,
      itemStyle: { color: props.color },
      lineStyle: { color: props.color, width: 3 },
      areaStyle: props.type === 'bar' ? undefined : { color: `${props.color}22` },
    }],
  });
}

onMounted(() => {
  render();
  window.addEventListener('resize', () => chart?.resize());
});

watch(() => [props.labels, props.values, props.color, props.type], render, { deep: true });

onBeforeUnmount(() => {
  chart?.dispose();
  chart = null;
});
</script>

<style scoped>
.chart {
  width: 100%;
  height: 260px;
}
</style>
