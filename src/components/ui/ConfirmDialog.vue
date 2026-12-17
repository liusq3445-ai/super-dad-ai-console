<script setup>
import { store, closeConfirm } from '../../lib/store'
import UiButton from './UiButton.vue'
import { TriangleAlert, X } from 'lucide-vue-next'

async function ok() {
  const fn = store.confirm.onConfirm
  closeConfirm()
  if (fn) await fn()
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="store.confirm.open" class="fixed inset-0 z-[80] flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]" @click="closeConfirm"></div>
        <div class="relative card w-full max-w-[400px] p-5 anim-pop" style="box-shadow: 0 24px 64px -16px rgba(15, 23, 42, 0.35)">
          <div class="flex items-start gap-3">
            <div
              class="w-9 h-9 rounded-xl grid place-items-center shrink-0"
              :class="store.confirm.danger ? 'bg-rose-50 text-rose-600' : 'bg-blue-50 text-blue-600'"
            >
              <TriangleAlert class="w-4 h-4" />
            </div>
            <div class="min-w-0 flex-1">
              <h3 class="text-[15px] font-semibold text-slate-900">{{ store.confirm.title }}</h3>
              <p class="mt-1.5 text-[12.5px] leading-relaxed text-slate-500 whitespace-pre-line">{{ store.confirm.message }}</p>
            </div>
            <button class="text-slate-400 hover:text-slate-600 -mt-1 -mr-1 p-1 rounded-md hover:bg-slate-100" @click="closeConfirm">
              <X class="w-4 h-4" />
            </button>
          </div>
          <div class="mt-5 flex justify-end gap-2">
            <UiButton variant="outline" size="md" @click="closeConfirm">取消</UiButton>
            <UiButton :variant="store.confirm.danger ? 'danger' : 'primary'" size="md" @click="ok">
              {{ store.confirm.confirmText || '确认' }}
            </UiButton>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
