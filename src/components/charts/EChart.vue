<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import * as echarts from 'echarts'

const props = defineProps({
  option: { type: Object, required: true },
  height: { type: String, default: '240px' },
})

const el = ref(null)
let chart = null
let ro = null

onMounted(() => {
  if (!el.value) return
  chart = echarts.init(el.value, null, { renderer: 'canvas' })
  chart.setOption(props.option, true)
  ro = new ResizeObserver(() => {
    if (chart) chart.resize()
  })
  ro.observe(el.value)
})

watch(
  () => props.option,
  (v) => {
    if (chart) chart.setOption(v, true)
  },
  { deep: true },
)

onBeforeUnmount(() => {
  if (ro) ro.disconnect()
  if (chart) {
    chart.dispose()
    chart = null
  }
})
</script>

<template>
  <div ref="el" :style="{ height, width: '100%' }"></div>
</template>
