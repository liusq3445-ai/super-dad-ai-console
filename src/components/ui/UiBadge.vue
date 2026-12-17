<script setup>
import { computed } from 'vue'

const props = defineProps({
  tone: { type: String, default: 'gray' },
  size: { type: String, default: 'md' },
  dot: Boolean,
})

const tones = {
  gray: 'bg-slate-100 text-slate-600 border-slate-200/70',
  blue: 'bg-blue-50 text-blue-700 border-blue-200/60',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200/60',
  amber: 'bg-amber-50 text-amber-700 border-amber-200/60',
  red: 'bg-rose-50 text-rose-700 border-rose-200/60',
  violet: 'bg-violet-50 text-violet-700 border-violet-200/60',
  sky: 'bg-sky-50 text-sky-700 border-sky-200/60',
  teal: 'bg-teal-50 text-teal-700 border-teal-200/60',
  outline: 'bg-white text-slate-600 border-slate-200',
  dark: 'bg-slate-900 text-white border-slate-900',
}
const dots = {
  gray: 'bg-slate-400',
  blue: 'bg-blue-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
  violet: 'bg-violet-500',
  sky: 'bg-sky-500',
  teal: 'bg-teal-500',
  outline: 'bg-slate-400',
  dark: 'bg-emerald-400',
}
const cls = computed(() => [
  'inline-flex items-center gap-1 rounded-full border font-medium leading-none whitespace-nowrap',
  props.size === 'sm' ? 'h-[18px] px-1.5 text-[10px]' : 'h-[22px] px-2 text-[11px]',
  tones[props.tone] || tones.gray,
])
</script>

<template>
  <span :class="cls">
    <span v-if="dot" class="w-1.5 h-1.5 rounded-full" :class="dots[tone] || dots.gray"></span>
    <slot />
  </span>
</template>
