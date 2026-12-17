<script setup>
import { ref, computed, reactive, watch, nextTick, onMounted } from 'vue'
import { store } from '../../lib/store'
import { fmtHMSms } from '../../lib/format'
import UiSelect from '../ui/UiSelect.vue'
import UiSwitch from '../ui/UiSwitch.vue'
import {
  Search, Terminal, ScrollText, CircleX, TriangleAlert, Layers, Inbox,
} from 'lucide-vue-next'

const LVL = {
  ERROR: { text: 'text-rose-300', cls: 'text-rose-400', badge: 'border-rose-500/30 bg-rose-500/15 text-rose-300' },
  WARN: { text: 'text-amber-200/90', cls: 'text-amber-400', badge: 'border-amber-500/30 bg-amber-500/15 text-amber-300' },
  INFO: { text: 'text-slate-300', cls: 'text-sky-400', badge: 'border-sky-500/20 bg-sky-500/10 text-sky-300' },
  DEBUG: { text: 'text-slate-400', cls: 'text-slate-500', badge: 'border-slate-600/50 bg-slate-500/10 text-slate-400' },
}
const LEVEL_TABS = ['ALL', 'ERROR', 'WARN', 'INFO', 'DEBUG']

const lvl = ref('ALL')
const source = ref('')
const kw = ref('')
const autoScroll = ref(true)
const box = ref(null)
const flash = reactive(new Set())

const counts = computed(() => {
  const c = { ALL: store.logs.length, ERROR: 0, WARN: 0, INFO: 0, DEBUG: 0 }
  for (const l of store.logs) c[l.level] = (c[l.level] || 0) + 1
  return c
})
const sourceOptions = computed(() =>
  Array.from(new Set(store.logs.map((l) => l.source))).sort().map((v) => ({ value: v, label: v })),
)
const filtered = computed(() => {
  const k = kw.value.trim().toLowerCase()
  return store.logs.filter(
    (l) =>
      (lvl.value === 'ALL' || l.level === lvl.value) &&
      (!source.value || l.source === source.value) &&
      (!k || `${l.message} ${l.source} ${l.traceId} ${l.level}`.toLowerCase().includes(k)),
  )
})

const tiles = computed(() => [
  {
    label: '日志事件总量', value: counts.value.ALL, unit: '条', sub: 'care_records / chat_messages 等真实事件',
    icon: ScrollText, bg: 'bg-blue-50', fg: 'text-blue-600',
  },
  {
    label: 'ERROR 错误', value: counts.value.ERROR, unit: '条', sub: '需要关注的失败事件',
    icon: CircleX, bg: 'bg-rose-50', fg: 'text-rose-600',
  },
  {
    label: 'WARN 警告', value: counts.value.WARN, unit: '条', sub: '体温偏高、意图待澄清、系统异常',
    icon: TriangleAlert, bg: 'bg-amber-50', fg: 'text-amber-600',
  },
  {
    label: '日志来源服务', value: sourceOptions.value.length, unit: '个', sub: 'care-record / agent-orchestrator / rbac-guard …',
    icon: Layers, bg: 'bg-slate-100', fg: 'text-slate-500',
  },
])

function scrollBottom() {
  nextTick(() => {
    const el = box.value
    if (el) el.scrollTop = el.scrollHeight
  })
}
function onAutoScroll(v) {
  autoScroll.value = v
  if (v) scrollBottom()
}

// 追踪最新一条日志，给新到达的行加短暂高亮
let lastSeenId = null
function markNew() {
  const logs = store.logs
  if (!logs.length) return
  const idx = lastSeenId ? logs.findIndex((l) => l.id === lastSeenId) : -1
  let fresh = []
  if (idx >= 0) fresh = logs.slice(idx + 1)
  else if (lastSeenId) fresh = [logs[logs.length - 1]]
  for (const l of fresh) {
    flash.add(l.id)
    setTimeout(() => flash.delete(l.id), 2000)
  }
  lastSeenId = logs[logs.length - 1].id
  if (autoScroll.value) scrollBottom()
}
watch(() => store.logs[store.logs.length - 1]?.id, markNew)
watch([lvl, source, kw], () => {
  if (autoScroll.value) scrollBottom()
})
onMounted(() => {
  lastSeenId = store.logs[store.logs.length - 1]?.id || null
  scrollBottom()
})
</script>

<template>
  <div class="space-y-3.5">
    <!-- 统计 -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div v-for="t in tiles" :key="t.label" class="card flex items-center gap-3 p-3.5">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl" :class="t.bg">
          <component :is="t.icon" class="h-4 w-4" :class="t.fg" />
        </span>
        <div class="min-w-0">
          <div class="text-[11px] text-slate-500">{{ t.label }}</div>
          <div class="mt-0.5 flex items-baseline gap-1">
            <span class="text-[20px] font-bold leading-none text-slate-900 tnum">{{ t.value }}</span>
            <span class="text-[10.5px] text-slate-400">{{ t.unit }}</span>
          </div>
          <div class="mt-1 truncate text-[10px] text-slate-400">{{ t.sub }}</div>
        </div>
      </div>
    </div>

    <!-- 日志控制台 -->
    <section class="card overflow-hidden">
      <!-- 工具栏 -->
      <div class="space-y-2.5 border-b border-slate-100 bg-white px-3.5 py-3">
        <div class="flex flex-wrap items-center gap-2">
          <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-900 text-emerald-400">
            <Terminal class="h-3.5 w-3.5" />
          </span>
          <div class="min-w-0">
            <div class="text-[12.5px] font-semibold leading-tight text-slate-800">实时日志事件流</div>
            <div class="mt-0.5 text-[10px] text-slate-400">api-gateway / agent-gateway / tool-runner / checkpoint / task-scheduler …</div>
          </div>
          <span class="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 live-dot"></span>LIVE
          </span>

          <div class="ml-auto flex flex-wrap items-center gap-2">
            <UiSelect v-model="source" :options="sourceOptions" placeholder="全部来源" />
            <div class="relative">
              <Search class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                v-model="kw"
                placeholder="搜索日志内容 / traceId"
                class="h-8 w-[200px] rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-[12px] text-slate-700 transition placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div class="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
              <span class="text-[10.5px] text-slate-500">自动滚动</span>
              <UiSwitch :model-value="autoScroll" @update:model-value="onAutoScroll" />
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="lv in LEVEL_TABS"
            :key="lv"
            class="flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition"
            :class="lvl === lv ? 'border-slate-900 bg-slate-900 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700'"
            @click="lvl = lv"
          >
            {{ lv === 'ALL' ? '全部级别' : lv }}
            <span
              class="rounded-full px-1 text-[10px] leading-[15px] tnum"
              :class="lvl === lv ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500'"
            >{{ counts[lv] }}</span>
          </button>
          <span class="ml-auto text-[10.5px] text-slate-400">
            当前显示 <b class="font-semibold text-slate-600 tnum">{{ filtered.length }}</b> / {{ store.logs.length }} 条
          </span>
        </div>
      </div>

      <!-- 日志行 -->
      <div ref="box" class="dark-scroll overflow-y-auto bg-[#0a1120]" style="height: calc(100vh - 322px); min-height: 360px">
        <div class="sticky top-0 z-10 flex items-center gap-2 border-b border-white/[.06] bg-[#0d1526]/95 px-3 py-1.5 font-mono text-[9.5px] uppercase tracking-wider text-slate-500 backdrop-blur">
          <span class="w-[86px] shrink-0">time</span>
          <span class="w-[48px] shrink-0">level</span>
          <span class="w-[104px] shrink-0">source</span>
          <span class="min-w-0 flex-1">message</span>
          <span class="w-[70px] shrink-0 text-right">trace</span>
        </div>

        <div v-if="!filtered.length" class="flex flex-col items-center gap-2 py-16 font-sans text-[12px] text-slate-500">
          <Inbox class="h-6 w-6 text-slate-700" />
          没有匹配当前筛选条件的日志事件
        </div>

        <div v-else class="px-1.5 py-1">
          <div
            v-for="l in filtered"
            :key="l.id"
            class="flex items-start gap-2 rounded px-1.5 py-[3px] font-mono text-[11px] leading-[1.55] transition-colors duration-700 hover:bg-white/[.04]"
            :class="flash.has(l.id) ? 'bg-sky-400/[.10]' : ''"
          >
            <span class="w-[86px] shrink-0 text-slate-500 tnum">{{ fmtHMSms(l.ts) }}</span>
            <span class="w-[48px] shrink-0">
              <span class="inline-block rounded border px-1 text-[9.5px] font-semibold leading-[15px]" :class="LVL[l.level]?.badge || LVL.INFO.badge">{{ l.level }}</span>
            </span>
            <span class="w-[104px] shrink-0 truncate text-sky-300/80">{{ l.source }}</span>
            <span class="min-w-0 flex-1 whitespace-pre-wrap break-all" :class="LVL[l.level]?.text || 'text-slate-300'">{{ l.message }}</span>
            <span class="w-[70px] shrink-0 truncate text-right text-[9.5px] text-slate-600">{{ l.traceId }}</span>
          </div>
        </div>
      </div>

      <!-- 底部状态 -->
      <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-3.5 py-2 text-[10.5px] text-slate-400">
        <span>日志经 SSE <span class="mono text-slate-500">/api/stream</span> 实时追加，新事件短暂高亮</span>
        <span class="flex items-center gap-1.5">
          <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 live-dot"></span>
          监控台每 2.5s 轮询 PostgreSQL 真实业务表，新事件经 SSE 实时推送
        </span>
      </div>
    </section>
  </div>
</template>
