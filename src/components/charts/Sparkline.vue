<script setup>
import { computed } from 'vue'

const props = defineProps({
  data: { type: Array, default: () => [] },
  color: { type: String, default: '#2563EB' },
  width: { type: Number, default: 88 },
  height: { type: Number, default: 30 },
})
const uid = `sp${Math.random().toString(36).slice(2, 9)}`

const paths = computed(() => {
  const d = props.data && props.data.length > 1 ? props.data : [0, 0]
  const min = Math.min(...d)
  const max = Math.max(...d)
  const span = max - min || 1
  const pts = d.map((v, i) => [
    (i / (d.length - 1)) * props.width,
    props.height - 3 - ((v - min) / span) * (props.height - 6),
  ])
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const area = `${line} L${props.width},${props.height} L0,${props.height} Z`
  return { line, area }
})
</script>

<template>
  <svg :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" fill="none" class="overflow-visible shrink-0">
    <defs>
      <linearGradient :id="uid" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" :stop-color="color" stop-opacity="0.2" />
        <stop offset="100%" :stop-color="color" stop-opacity="0" />
      </linearGradient>
    </defs>
    <path :d="paths.area" :fill="`url(#${uid})`" />
    <path :d="paths.line" :stroke="color" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
</template>
