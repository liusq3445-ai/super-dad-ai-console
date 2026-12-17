<script setup>
import { computed } from 'vue'

const props = defineProps({
  value: { type: Number, default: 0 },
  tone: { type: String, default: 'blue' },
  height: { type: String, default: '6px' },
})
const tones = {
  blue: 'bg-blue-600',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
  slate: 'bg-slate-400',
}
const width = computed(() => `${Math.min(100, Math.max(0, Number(props.value) || 0))}%`)
</script>

<template>
  <div class="w-full rounded-full bg-slate-100 overflow-hidden" :style="{ height }">
    <div
      class="h-full rounded-full transition-all duration-500"
      :class="tones[tone] || tones.blue"
      :style="{ width }"
    ></div>
  </div>
</template>
