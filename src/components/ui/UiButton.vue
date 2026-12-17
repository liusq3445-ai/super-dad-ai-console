<script setup>
import { computed } from 'vue'

const props = defineProps({
  variant: { type: String, default: 'default' },
  size: { type: String, default: 'md' },
  loading: Boolean,
})

const variants = {
  default: 'bg-slate-900 text-white hover:bg-slate-800 shadow-sm',
  primary: 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm shadow-blue-600/20',
  outline: 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  soft: 'bg-blue-50 text-blue-700 hover:bg-blue-100',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm shadow-rose-600/20',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm shadow-emerald-600/20',
  warn: 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100',
}
const sizes = {
  xs: 'h-6 px-2 text-[11px] rounded-md gap-1',
  sm: 'h-7 px-2.5 text-[12px] rounded-lg gap-1.5',
  md: 'h-8 px-3 text-[12.5px] rounded-lg gap-1.5',
  lg: 'h-9 px-3.5 text-[13px] rounded-lg gap-2',
  icon: 'h-8 w-8 rounded-lg justify-center',
}

const cls = computed(() => [
  'inline-flex items-center justify-center font-medium transition-all duration-150 select-none whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 disabled:opacity-50 disabled:pointer-events-none active:scale-[.985]',
  variants[props.variant] || variants.default,
  sizes[props.size] || sizes.md,
])
</script>

<template>
  <button :class="cls" :disabled="disabled || loading">
    <span
      v-if="loading"
      class="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-70"
    ></span>
    <slot />
  </button>
</template>
