<script setup>
defineProps({ modelValue: Boolean, disabled: Boolean })
const emit = defineEmits(['update:modelValue'])
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="relative inline-flex h-[18px] w-[32px] shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 disabled:opacity-50"
    :class="modelValue ? 'bg-blue-600' : 'bg-slate-200'"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span
      class="inline-block h-[14px] w-[14px] rounded-full bg-white shadow-sm transition-transform duration-200"
      :class="modelValue ? 'translate-x-[16px]' : 'translate-x-[2px]'"
    ></span>
  </button>
</template>
