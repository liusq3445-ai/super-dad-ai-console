<script setup>
import { computed } from 'vue'
import { store } from '../../lib/store'
import { fmtInt, timeAgo } from '../../lib/format'
import Sparkline from '../charts/Sparkline.vue'
import EChart from '../charts/EChart.vue'
import UiBadge from '../ui/UiBadge.vue'
import {
  Baby, ClipboardList, Bot, ShieldCheck, UserCheck, BellRing, TrendingUp, TrendingDown,
  Siren, TriangleAlert, Info, ChevronRight, Database, Server, Cpu, Zap, BookOpen, Clock as ClockIcon,
  WifiOff, Activity, ArrowUpRight, Layers,
} from 'lucide-vue-next'

const ago = (ts) => timeAgo(ts, store.clock)

// ------------------------------------------------------------------ KPI
const KPI_META = {
  activeBabies: { icon: Baby, tint: 'bg-blue-50 text-blue-600', to: 'users' },
  recordsToday: { icon: ClipboardList, tint: 'bg-sky-50 text-sky-600', to: 'logs' },
  aiSessions: { icon: Bot, tint: 'bg-violet-50 text-violet-600', to: 'agent' },
  vaccineRate: { icon: ShieldCheck, tint: 'bg-emerald-50 text-emerald-600', to: 'users' },
  pendingConfirms: { icon: UserCheck, tint: 'bg-amber-50 text-amber-600', to: 'tasks' },
  openAlerts: { icon: BellRing, tint: 'bg-rose-50 text-rose-600', to: 'alerts' },
}
const KPI_ORDER = ['activeBabies', 'recordsToday', 'aiSessions', 'vaccineRate', 'pendingConfirms', 'openAlerts']
const kpiCards = computed(() => KPI_ORDER.map((k) => ({ ...(store.kpis[k] || { label: k }), key: k, meta: KPI_META[k] })))
function changeCls(k) {
  if (k.tone === 'bad') return 'bg-rose-50 text-rose-600'
  if (k.tone === 'good') return 'bg-emerald-50 text-emerald-700'
  return 'bg-slate-100 text-slate-500'
}
function sparkColor(k) {
  if (k.tone === 'bad') return '#F43F5E'
  return '#2563EB'
}

// ------------------------------------------------------------------ 趋势图
const RANGES = [
  { key: '24h', label: '24 小时' },
  { key: '7d', label: '7 天' },
  { key: '30d', label: '30 天' },
]
const cur = computed(() => store.series[store.trendRange] || { labels: [], records: [], sessions: [], active: [] })
const totals = computed(() => ({
  records: cur.value.records.reduce((a, b) => a + b, 0),
  sessions: cur.value.sessions.reduce((a, b) => a + b, 0),
}))
const trendOption = computed(() => {
  const c = cur.value
  const dense = store.trendRange === '30d'
  return {
    color: ['#2563EB', '#8B5CF6', '#10B981'],
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(15, 23, 42, 0.92)',
      borderWidth: 0,
      padding: [8, 12],
      textStyle: { color: '#e2e8f0', fontSize: 11 },
      valueFormatter: (v) => fmtInt(v),
      axisPointer: { type: 'line', lineStyle: { color: '#cbd5e1', type: 'dashed' } },
    },
    legend: { right: 4, top: 0, itemWidth: 10, itemHeight: 6, textStyle: { fontSize: 10.5, color: '#64748b' } },
    grid: { left: 6, right: 10, top: 30, bottom: 4, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: c.labels,
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      axisTick: { show: false },
      axisLabel: {
        color: '#94a3b8',
        fontSize: 10,
        interval: store.trendRange === '30d' ? 4 : store.trendRange === '24h' ? 2 : 0,
      },
    },
    yAxis: [
      {
        type: 'value',
        name: '记录 / 对话',
        nameTextStyle: { color: '#94a3b8', fontSize: 10, align: 'left' },
        axisLabel: { color: '#94a3b8', fontSize: 10 },
        splitLine: { lineStyle: { color: '#eef2f7' } },
      },
      {
        type: 'value',
        name: '活跃宝宝',
        nameTextStyle: { color: '#94a3b8', fontSize: 10, align: 'right' },
        axisLabel: { color: '#94a3b8', fontSize: 10 },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '照护记录',
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 5,
        showSymbol: !dense,
        data: c.records,
        lineStyle: { width: 2.4 },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(37, 99, 235, 0.20)' },
              { offset: 1, color: 'rgba(37, 99, 235, 0)' },
            ],
          },
        },
      },
      { name: 'AI 对话', type: 'line', smooth: true, symbol: 'circle', symbolSize: 4, showSymbol: !dense, data: c.sessions, lineStyle: { width: 2 } },
      { name: '活跃宝宝', type: 'line', yAxisIndex: 1, smooth: true, symbol: 'none', data: c.active, lineStyle: { width: 1.8, type: 'dashed' } },
    ],
  }
})
const rangeLabel = computed(() => RANGES.find((r) => r.key === store.trendRange)?.label || '')

// ------------------------------------------------------------------ 意图分布
const intentsSorted = computed(() => (store.intents || []).slice().sort((a, b) => b.count - a.count))
const intentTotal = computed(() => (store.intents || []).reduce((a, b) => a + b.count, 0))
const intentOption = computed(() => ({
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 0,
    padding: [8, 12],
    textStyle: { color: '#e2e8f0', fontSize: 11 },
    formatter: (p) => `${p.name}<br/><b>${fmtInt(p.value)}</b> 次 · ${p.percent}%`,
  },
  series: [
    {
      type: 'pie',
      radius: ['58%', '82%'],
      center: ['50%', '50%'],
      avoidLabelOverlap: false,
      padAngle: 2,
      itemStyle: { borderColor: '#fff', borderWidth: 1.5, borderRadius: 5 },
      label: { show: false },
      labelLine: { show: false },
      data: (store.intents || []).map((i) => ({ name: i.name, value: i.count, itemStyle: { color: i.color } })),
    },
  ],
}))

// ------------------------------------------------------------------ 告警 / 系统 / 事件
const LEVEL_META = {
  critical: { label: '严重', cls: 'bg-rose-50 text-rose-600', icon: Siren },
  warning: { label: '警告', cls: 'bg-amber-50 text-amber-600', icon: TriangleAlert },
  info: { label: '提示', cls: 'bg-sky-50 text-sky-600', icon: Info },
}
const openAlerts = computed(() =>
  (store.alerts || [])
    .slice()
    .sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5),
)

const sys = computed(() => store.system || {})
const sysRows = computed(() => [
  { label: 'FastAPI 后端', ok: !!sys.value.api?.ok, value: sys.value.api?.ok ? '在线' : sys.value.api?.error || '离线', icon: Server },
  { label: 'PostgreSQL', ok: !!sys.value.db?.ok, value: sys.value.db?.ok ? `${sys.value.db?.database}` : '异常', icon: Database },
  { label: 'LLM', ok: !!sys.value.llm?.ok, value: sys.value.llm?.ok ? `${sys.value.llm?.provider} · ${sys.value.llm?.model}` : '不可用', icon: Cpu },
  { label: '意图模型', ok: !!sys.value.intent?.ok, value: sys.value.intent?.ok ? 'BERT ONNX' : '降级', icon: Zap },
  { label: 'RAG 检索', ok: !!sys.value.rag?.ok, value: sys.value.rag?.ok ? sys.value.rag?.collection : '降级', icon: BookOpen },
  { label: 'Checkpoint', ok: !!sys.value.checkpoint?.ok, value: `${sys.value.checkpoint?.threads ?? '—'} 线程`, icon: ShieldCheck },
])

const recentLogs = computed(() => (store.logs || []).slice(-6).reverse())
const LVL_CLS = {
  ERROR: 'text-rose-600',
  WARN: 'text-amber-600',
  INFO: 'text-sky-600',
  DEBUG: 'text-slate-400',
}
function go(view) {
  store.view = view
}
</script>

<template>
  <div class="space-y-3.5">
    <!-- KPI 卡片 -->
    <div class="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
      <button
        v-for="k in kpiCards"
        :key="k.key"
        class="card group p-3.5 text-left transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
        @click="go(k.meta.to)"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="truncate text-[11px] font-medium text-slate-500">{{ k.label }}</div>
            <div class="mt-1 flex items-baseline gap-1">
              <span class="text-[23px] font-bold leading-none text-slate-900 tnum">{{ k.display }}</span>
              <span class="text-[10.5px] text-slate-400">{{ k.unit }}</span>
            </div>
          </div>
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl transition group-hover:scale-105" :class="k.meta.tint">
            <component :is="k.meta.icon" class="h-4 w-4" />
          </span>
        </div>
        <div class="mt-2.5 flex items-end justify-between gap-2">
          <div class="min-w-0">
            <span class="inline-flex items-center gap-0.5 rounded-md px-1.5 py-[2px] text-[9.5px] font-medium" :class="changeCls(k)">
              <component :is="k.trend === 'down' ? TrendingDown : TrendingUp" class="h-2.5 w-2.5" />
              {{ k.change }}
            </span>
            <div class="mt-1 truncate text-[9.5px] text-slate-400" :title="k.hint">{{ k.hint }}</div>
          </div>
          <Sparkline v-if="k.spark && k.spark.length > 1" :data="k.spark" :color="sparkColor(k)" :width="64" :height="24" />
        </div>
      </button>
    </div>

    <!-- 趋势图 -->
    <section class="card overflow-hidden">
      <div class="card-head">
        <div>
          <div class="card-title flex items-center gap-1.5">
            <Activity class="h-3.5 w-3.5 text-blue-600" />照护记录 / AI 对话趋势
          </div>
          <div class="card-sub mt-0.5">
            由 PostgreSQL 按小时 / 天分桶实时聚合 · {{ rangeLabel }} · 记录 {{ fmtInt(totals.records) }} 条 · 家长提问 {{ fmtInt(totals.sessions) }} 次
          </div>
        </div>
        <div class="flex items-center gap-1 rounded-lg bg-slate-100/80 p-0.5">
          <button
            v-for="r in RANGES"
            :key="r.key"
            class="rounded-md px-2.5 py-1 text-[10.5px] font-medium transition"
            :class="store.trendRange === r.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'"
            @click="store.trendRange = r.key"
          >{{ r.label }}</button>
        </div>
      </div>
      <div class="px-3 pb-3 pt-2">
        <EChart :option="trendOption" height="238px" />
      </div>
    </section>

    <!-- 意图 / 告警 / 系统 -->
    <div class="grid grid-cols-1 gap-3.5 xl:grid-cols-3">
      <!-- 意图分布 -->
      <section class="card overflow-hidden">
        <div class="card-head">
          <div>
            <div class="card-title">真实意图分布</div>
            <div class="card-sub mt-0.5">chat_messages.meta → intent · 共 {{ fmtInt(intentTotal) }} 轮</div>
          </div>
          <button class="flex items-center gap-0.5 text-[10.5px] font-medium text-blue-600 hover:text-blue-700" @click="go('agent')">
            编排详情 <ChevronRight class="h-3 w-3" />
          </button>
        </div>
        <div class="p-3">
          <template v-if="intentsSorted.length">
            <div class="flex items-center gap-3">
              <div class="h-[124px] w-[124px] shrink-0">
                <EChart :option="intentOption" height="124px" />
              </div>
              <div class="min-w-0 flex-1 space-y-1">
                <div v-for="i in intentsSorted.slice(0, 6)" :key="i.key" class="flex items-center gap-1.5">
                  <span class="h-2 w-2 shrink-0 rounded-[3px]" :style="{ background: i.color }"></span>
                  <span class="min-w-0 flex-1 truncate text-[10.5px] text-slate-600">{{ i.name }}</span>
                  <span class="mono text-[10.5px] font-semibold text-slate-800">{{ i.count }}</span>
                  <span class="w-8 text-right text-[9.5px] text-slate-400">{{ intentTotal ? Math.round((i.count / intentTotal) * 100) : 0 }}%</span>
                </div>
              </div>
            </div>
          </template>
          <div v-else class="grid h-[140px] place-items-center text-[11px] text-slate-400">还没有 AI 对话数据，去右侧家长端聊一句</div>
        </div>
      </section>

      <!-- 告警 -->
      <section class="card overflow-hidden">
        <div class="card-head">
          <div>
            <div class="card-title">最新风险告警</div>
            <div class="card-sub mt-0.5">基于真实业务规则派生 · 待处理 {{ store.alerts.filter((a) => a.status === 'open').length }} 条</div>
          </div>
          <button class="flex items-center gap-0.5 text-[10.5px] font-medium text-blue-600 hover:text-blue-700" @click="go('alerts')">
            全部告警 <ChevronRight class="h-3 w-3" />
          </button>
        </div>
        <div class="divide-y divide-slate-50">
          <div v-for="a in openAlerts" :key="a.id" class="flex items-start gap-2 px-3 py-2">
            <span class="mt-[1px] grid h-5 w-5 shrink-0 place-items-center rounded-md" :class="(LEVEL_META[a.level] || LEVEL_META.info).cls">
              <component :is="(LEVEL_META[a.level] || LEVEL_META.info).icon" class="h-3 w-3" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="truncate text-[11px] font-medium text-slate-800">{{ a.title }}</div>
              <div class="mt-0.5 flex items-center gap-1.5 text-[9px] text-slate-400">
                <span>{{ a.source }}</span>
                <span>·</span>
                <span>{{ ago(a.createdAt) }}</span>
                <span v-if="a.status !== 'open'" class="rounded bg-slate-100 px-1 text-slate-500">{{ a.status === 'acked' ? '处理中' : '已关闭' }}</span>
              </div>
            </div>
          </div>
          <div v-if="!openAlerts.length" class="grid h-[140px] place-items-center text-[11px] text-slate-400">暂无告警，系统运行平稳</div>
        </div>
      </section>

      <!-- 系统健康 -->
      <section class="card overflow-hidden">
        <div class="card-head">
          <div>
            <div class="card-title">真实服务健康</div>
            <div class="card-sub mt-0.5">来自 /api/health 与数据库直连</div>
          </div>
          <button class="flex items-center gap-0.5 text-[10.5px] font-medium text-blue-600 hover:text-blue-700" @click="go('db')">
            数据与知识库 <ChevronRight class="h-3 w-3" />
          </button>
        </div>
        <div class="divide-y divide-slate-50">
          <div v-for="r in sysRows" :key="r.label" class="flex items-center gap-2 px-3 py-[7px]">
            <span class="grid h-5 w-5 shrink-0 place-items-center rounded-md" :class="r.ok ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'">
              <component :is="r.ok ? r.icon : WifiOff" class="h-3 w-3" />
            </span>
            <span class="w-[86px] shrink-0 text-[10.5px] text-slate-500">{{ r.label }}</span>
            <span class="mono min-w-0 flex-1 truncate text-right text-[10px] font-medium" :class="r.ok ? 'text-slate-700' : 'text-rose-500'">{{ r.value }}</span>
          </div>
        </div>
      </section>
    </div>

    <!-- 最近事件 -->
    <section class="card overflow-hidden">
      <div class="card-head">
        <div>
          <div class="card-title flex items-center gap-1.5"><Layers class="h-3.5 w-3.5 text-blue-600" />最近写入事件</div>
          <div class="card-sub mt-0.5">来自 care_records / chat_messages / vaccine_plan / daily_reports 的真实事件</div>
        </div>
        <button class="flex items-center gap-0.5 text-[10.5px] font-medium text-blue-600 hover:text-blue-700" @click="go('logs')">
          日志事件流 <ChevronRight class="h-3 w-3" />
        </button>
      </div>
      <div class="divide-y divide-slate-50">
        <div v-for="l in recentLogs" :key="l.id" class="flex items-center gap-2 px-3.5 py-2">
          <span class="mono w-[60px] shrink-0 text-[10px] text-slate-400">{{ new Date(l.ts).toLocaleTimeString('zh-CN', { hour12: false }) }}</span>
          <span class="w-[42px] shrink-0 text-[9.5px] font-semibold" :class="LVL_CLS[l.level] || 'text-slate-400'">{{ l.level }}</span>
          <span class="w-[110px] shrink-0 truncate text-[10px] text-slate-400">{{ l.source }}</span>
          <span class="min-w-0 flex-1 truncate text-[11px] text-slate-700">{{ l.message }}</span>
        </div>
        <div v-if="!recentLogs.length" class="grid h-[70px] place-items-center text-[11px] text-slate-400">暂无事件</div>
      </div>
    </section>
  </div>
</template>
