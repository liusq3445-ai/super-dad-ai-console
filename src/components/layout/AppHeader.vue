<script setup>
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import { store, setRole } from '../../lib/store'
import { ROLES, roleMeta } from '../../lib/roles'
import { Baby, ChevronDown, Check, Wifi, WifiOff } from 'lucide-vue-next'

const open = ref(false)
const root = ref(null)
const current = computed(() => roleMeta(store.role))

function onDocClick(e) {
  if (root.value && !root.value.contains(e.target)) open.value = false
}
function choose(key) {
  open.value = false
  setRole(key)
}
onMounted(() => document.addEventListener('click', onDocClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocClick))
</script>

<template>
  <header class="relative z-40 flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white px-3.5">
    <div class="flex items-center gap-2.5 min-w-0">
      <div class="grid h-[30px] w-[30px] place-items-center rounded-[9px] bg-gradient-to-br from-blue-600 to-sky-400 shadow-sm shadow-blue-600/25 shrink-0">
        <Baby class="h-[17px] w-[17px] text-white" />
      </div>
      <div class="flex items-baseline gap-2 min-w-0">
        <span class="text-[14.5px] font-bold tracking-tight text-slate-900 whitespace-nowrap">超级奶爸AI</span>
        <span class="hidden h-3.5 w-px bg-slate-200 sm:block"></span>
        <span class="hidden text-[12.5px] font-medium text-slate-500 sm:block whitespace-nowrap">运营监控台</span>
      </div>
      <span class="hidden md:inline-flex items-center gap-1.5 h-[22px] rounded-full border border-emerald-200/70 bg-emerald-50 px-2 text-[10.5px] font-medium text-emerald-700">
        <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 live-dot"></span>真实数据接入
      </span>
      <span class="hidden xl:inline text-[10.5px] mono text-slate-300 pl-1">real-db bridge</span>
    </div>

    <div class="flex items-center gap-2.5 shrink-0">
      <div
        class="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors"
        :class="store.live ? 'border-emerald-200/70 bg-emerald-50/70 text-emerald-700' : 'border-amber-200/70 bg-amber-50/70 text-amber-700'"
        :title="store.live ? 'SSE 实时连接正常' : '实时连接已断开，正在重连'"
      >
        <component :is="store.live ? Wifi : WifiOff" class="h-3.5 w-3.5" />
        <span class="hidden sm:inline">{{ store.live ? '实时连接' : '重连中…' }}</span>
        <span class="h-1.5 w-1.5 rounded-full" :class="store.live ? 'bg-emerald-500 live-dot' : 'bg-amber-500'"></span>
      </div>

      <span class="hidden h-5 w-px bg-slate-200 sm:block"></span>

      <div ref="root" class="relative">
        <button
          class="flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-white pl-1 pr-2.5 text-left transition hover:bg-slate-50"
          @click="open = !open"
          :aria-expanded="open"
        >
          <span class="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br text-[10px] font-bold text-white shadow-sm" :class="current.ring">
            {{ current.avatar }}
          </span>
          <span class="hidden sm:block text-[12px] font-medium text-slate-700 leading-none">{{ current.short }}视角</span>
          <ChevronDown class="h-3.5 w-3.5 text-slate-400 transition-transform" :class="open ? 'rotate-180' : ''" />
        </button>

        <Transition name="fade">
          <div
            v-if="open"
            class="absolute right-0 top-[calc(100%+6px)] z-50 w-[292px] rounded-xl border border-slate-200/90 bg-white p-1.5"
            style="box-shadow: 0 18px 44px -12px rgba(15, 23, 42, 0.22), 0 4px 12px -4px rgba(15, 23, 42, 0.08)"
          >
            <div class="px-2 pb-1.5 pt-1 text-[10.5px] text-slate-400 leading-relaxed">
              演示角色视角 · 权限由监控台服务端与真实代理双重校验
            </div>
            <button
              v-for="r in ROLES"
              :key="r.key"
              class="flex w-full items-start gap-2.5 rounded-lg p-2 text-left transition"
              :class="store.role === r.key ? 'bg-blue-50/70' : 'hover:bg-slate-50'"
              @click="choose(r.key)"
            >
              <span class="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br text-[11px] font-bold text-white shadow-sm" :class="r.ring">
                {{ r.avatar }}
              </span>
              <span class="min-w-0 flex-1">
                <span class="flex items-center gap-1.5">
                  <span class="text-[12.5px] font-semibold text-slate-800">{{ r.label }}</span>
                  <span class="rounded bg-slate-100 px-1.5 py-[1px] text-[9.5px] text-slate-500">{{ r.tag }}</span>
                  <Check v-if="store.role === r.key" class="ml-auto h-3.5 w-3.5 text-blue-600" :stroke-width="2.5" />
                </span>
                <span class="mt-0.5 block text-[11px] leading-relaxed text-slate-500">{{ r.desc }}</span>
              </span>
            </button>
          </div>
        </Transition>
      </div>
    </div>
  </header>
</template>
