<script setup>
import { ChevronDown } from 'lucide-vue-next'

defineProps({
  modelValue: { type: [String, Number], default: '' },
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue'])
</script>

<template>
  <div class="relative inline-flex items-center">
    <select
      :value="modelValue"
      @change="emit('update:modelValue', $event.target.value)"
      class="appearance-none bg-white border border-slate-200 rounded-lg pl-2.5 pr-7 h-8 text-[12px] text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-400 transition cursor-pointer"
    >
      <option v-if="placeholder" value="">{{ placeholder }}</option>
      <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
    </select>
    <ChevronDown class="pointer-events-none absolute right-2 w-3.5 h-3.5 text-slate-400" />
  </div>
</template>
