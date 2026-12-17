<script setup>
import { store, dismissToast } from '../../lib/store'
import { X, CircleCheck, TriangleAlert, Info, CircleX } from 'lucide-vue-next'

const tone = {
  success: { icon: CircleCheck, text: 'text-emerald-600', box: 'border-emerald-200/80' },
  error: { icon: CircleX, text: 'text-rose-600', box: 'border-rose-200/80' },
  warning: { icon: TriangleAlert, text: 'text-amber-600', box: 'border-amber-200/80' },
  info: { icon: Info, text: 'text-blue-600', box: 'border-slate-200/90' },
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed bottom-5 right-5 z-[90] flex flex-col gap-2 w-[350px] max-w-[calc(100vw-32px)] pointer-events-none">
      <TransitionGroup name="toast">
        <div
          v-for="t in store.toasts"
          :key="t.id"
          class="pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-white/95 backdrop-blur px-3.5 py-3 text-[12.5px]"
          :class="(tone[t.type] || tone.info).box"
          style="box-shadow: 0 12px 32px -8px rgba(15, 23, 42, 0.2), 0 4px 12px -4px rgba(15, 23, 42, 0.08)"
        >
          <component :is="(tone[t.type] || tone.info).icon" class="w-4 h-4 mt-0.5 shrink-0" :class="(tone[t.type] || tone.info).text" />
          <div class="flex-1 min-w-0 leading-relaxed text-slate-700 break-words">{{ t.message }}</div>
          <button class="text-slate-300 hover:text-slate-500 shrink-0 mt-0.5" @click="dismissToast(t.id)">
            <X class="w-3.5 h-3.5" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
