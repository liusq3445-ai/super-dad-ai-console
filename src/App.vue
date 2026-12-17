<script setup>
import { computed, onMounted, onBeforeUnmount } from 'vue'
import { store, initApp } from './lib/store'
import { initReal } from './lib/realStore'
import AppHeader from './components/layout/AppHeader.vue'
import ConsoleRail from './components/layout/ConsoleRail.vue'
import ConsoleToolbar from './components/layout/ConsoleToolbar.vue'
import DemoGuide from './components/layout/DemoGuide.vue'
import PhoneStage from './components/phone/PhoneStage.vue'
import Toasts from './components/ui/Toasts.vue'
import ConfirmDialog from './components/ui/ConfirmDialog.vue'
import OverviewView from './components/views/OverviewView.vue'
import AlertsView from './components/views/AlertsView.vue'
import DatabaseView from './components/views/DatabaseView.vue'
import UsersView from './components/views/UsersView.vue'
import TasksView from './components/views/TasksView.vue'
import AgentView from './components/views/AgentView.vue'
import LogsView from './components/views/LogsView.vue'
import AccessView from './components/views/AccessView.vue'
import { Baby, LoaderCircle, WifiOff, RotateCw } from 'lucide-vue-next'

const VIEWS = {
  overview: OverviewView,
  alerts: AlertsView,
  db: DatabaseView,
  users: UsersView,
  tasks: TasksView,
  agent: AgentView,
  logs: LogsView,
  access: AccessView,
}
const currentView = computed(() => VIEWS[store.view] || OverviewView)

let clockTimer = null
onMounted(() => {
  initApp()
  initReal()
  clockTimer = setInterval(() => {
    store.clock = Date.now()
  }, 1000)
})
onBeforeUnmount(() => {
  if (clockTimer) clearInterval(clockTimer)
})

function retryInit() {
  store.error = null
  initApp()
  initReal()
}
</script>

<template>
  <div class="flex h-screen flex-col overflow-hidden bg-[#f4f6f9] text-slate-900">
    <AppHeader />

    <!-- 初始化加载 -->
    <div v-if="!store.ready && !store.error" class="flex flex-1 flex-col items-center justify-center gap-3">
      <div class="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-400 shadow-lg shadow-blue-600/25">
        <Baby class="h-6 w-6 text-white" />
      </div>
      <div class="flex items-center gap-2 text-[12.5px] text-slate-500">
        <LoaderCircle class="h-3.5 w-3.5 animate-spin text-blue-600" />
        正在连接真实 PostgreSQL 并聚合监控数据…
      </div>
    </div>

    <!-- 初始化失败 -->
    <div v-else-if="!store.ready && store.error" class="flex flex-1 items-center justify-center p-6">
      <div class="card w-[440px] p-6 text-center">
        <div class="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-rose-50 text-rose-600">
          <WifiOff class="h-5 w-5" />
        </div>
        <div class="mt-3 text-[15px] font-semibold text-slate-900">无法读取真实数据库</div>
        <p class="mt-1.5 text-[12px] leading-relaxed text-slate-500">
          请确认 PostgreSQL（在 <span class="mono text-slate-600">.env</span> 的 <span class="mono text-slate-600">REAL_DB_HOST:REAL_DB_PORT/REAL_DB_NAME</span> 中配置）可达，
          并确认监控台服务已启动（<span class="mono text-slate-600">node server/index.mjs</span>）。
        </p>
        <p class="mono mt-2 rounded-lg bg-slate-50 px-2 py-1.5 text-[11px] text-rose-500">{{ store.error }}</p>
        <button
          class="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-[12.5px] font-medium text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
          @click="retryInit"
        >
          <RotateCw class="h-3.5 w-3.5" />重新连接
        </button>
      </div>
    </div>

    <!-- 主布局：真实接入引导 | 图标导航 | 监控台内容 | 真实家长端手机 -->
    <div v-else class="flex min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
      <DemoGuide />
      <ConsoleRail />

      <main class="flex min-w-[540px] flex-1 flex-col overflow-hidden">
        <ConsoleToolbar />
        <div class="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4">
          <Transition name="fade" mode="out-in">
            <component :is="currentView" :key="store.view" />
          </Transition>
        </div>
      </main>

      <aside
        class="relative flex w-[340px] shrink-0 items-center justify-center overflow-hidden border-l border-slate-800/60 bg-gradient-to-b from-[#0b1324] via-[#101c33] to-[#0a1120] xl:w-[356px]"
      >
        <!-- 背景装饰 -->
        <div class="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-blue-500/25 blur-3xl"></div>
        <div class="pointer-events-none absolute bottom-0 right-0 h-64 w-64 translate-x-1/3 translate-y-1/3 rounded-full bg-sky-400/10 blur-3xl"></div>
        <div class="pointer-events-none absolute bottom-10 -left-16 h-48 w-48 rounded-full bg-indigo-500/10 blur-3xl"></div>
        <div
          class="pointer-events-none absolute inset-0 opacity-[0.07]"
          style="background-image: radial-gradient(#ffffff 1px, transparent 1px); background-size: 18px 18px"
        ></div>
        <PhoneStage />
      </aside>
    </div>

    <Toasts />
    <ConfirmDialog />
  </div>
</template>
