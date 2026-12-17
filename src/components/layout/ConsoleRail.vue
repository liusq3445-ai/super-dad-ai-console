<script setup>
import { computed } from 'vue'
import { store } from '../../lib/store'
import { LayoutDashboard, BellRing, Database, Users, ListChecks, Bot, ScrollText, ShieldCheck } from 'lucide-vue-next'

const items = [
  { id: 'overview', label: '总览', icon: LayoutDashboard },
  { id: 'alerts', label: '告警', icon: BellRing },
  { id: 'db', label: '数据', icon: Database },
  { id: 'users', label: '用户', icon: Users },
  { id: 'tasks', label: '任务', icon: ListChecks },
  { id: 'agent', label: 'Agent', icon: Bot },
  { id: 'logs', label: '日志', icon: ScrollText },
  { id: 'access', label: '权限', icon: ShieldCheck },
]

const openAlertCount = computed(() => store.alerts.filter((a) => a.status === 'open').length)
</script>

<template>
  <nav class="flex w-[62px] shrink-0 flex-col items-center gap-1 border-r border-slate-200/80 bg-white py-3">
    <button
      v-for="it in items"
      :key="it.id"
      class="relative flex w-[50px] flex-col items-center justify-center gap-1 rounded-xl py-2 transition-all duration-150"
      :class="store.view === it.id ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'"
      :title="it.label"
      @click="store.view = it.id"
    >
      <span
        v-if="store.view === it.id"
        class="absolute -left-[6px] top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-blue-600"
      ></span>
      <div class="relative">
        <component :is="it.icon" class="h-[17px] w-[17px]" :stroke-width="store.view === it.id ? 2.2 : 1.8" />
        <span
          v-if="it.id === 'alerts' && openAlertCount > 0"
          class="absolute -right-2 -top-1.5 grid h-[15px] min-w-[15px] place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white ring-2 ring-white"
        >{{ openAlertCount > 99 ? '99+' : openAlertCount }}</span>
      </div>
      <span class="text-[10.5px] leading-none font-medium">{{ it.label }}</span>
    </button>
  </nav>
</template>
