<script setup>
import { computed } from 'vue'
import { store } from '../../lib/store'
import { timeAgo, fmtInt } from '../../lib/format'
import EChart from '../charts/EChart.vue'
import UiBadge from '../ui/UiBadge.vue'
import {
  Bot, Target, Wrench, ShieldCheck, Database, UserCheck, Workflow, ArrowRight, Sparkles, Timer, MessagesSquare,
} from 'lucide-vue-next'

const ago = (ts) => timeAgo(ts, store.clock)
const a = computed(() => store.agent || {})
const INTENT_LABELS = {
  care_record: '照护记录', growth: '生长评估', analysis: '数据分析', vaccine: '疫苗',
  knowledge: '育儿知识', chitchat: '闲聊', fallback: '待澄清',
}
const NODE_LABELS = {
  classify: '意图分类', precheck: '槽位预检', plan: '规划 Planner', execute: '工具执行',
  reflect: '反思 Reflector', confirm: '确认门', respond: '生成回复',
}
const SOURCE_CLS = {
  bert: 'text-blue-700 bg-blue-50', llm: 'text-violet-700 bg-violet-50',
  rule: 'text-amber-700 bg-amber-50', none: 'text-slate-500 bg-slate-100',
}

const metrics = computed(() => [
  {
    label: '已处理对话轮次', value: fmtInt(a.value.turnsTotal || 0), unit: '轮',
    sub: `今日新增 ${a.value.turnsToday || 0} 轮 · chat_messages`,
    icon: MessagesSquare, bg: 'bg-blue-50', fg: 'text-blue-600',
  },
  {
    label: 'BERT 意图占比', value: (a.value.bertRate ?? 0).toFixed(1), unit: '%',
    sub: 'chat_messages.meta.intent_source',
    icon: Target, bg: 'bg-sky-50', fg: 'text-sky-600',
  },
  {
    label: '工具调用次数', value: fmtInt(a.value.toolCalls || 0), unit: '次',
    sub: `覆盖 ${(a.value.toolTop || []).length} 个真实工具`,
    icon: Wrench, bg: 'bg-emerald-50', fg: 'text-emerald-600',
  },
  {
    label: '确认门累计拦截', value: a.value.confirmTotal || 0, unit: '次',
    sub: `当前挂起 ${a.value.pendingConfirms || 0} 项 · checkpoint`,
    icon: ShieldCheck, bg: 'bg-amber-50', fg: 'text-amber-600',
  },
  {
    label: '知识库文档', value: a.value.kbDocs || 0, unit: '篇',
    sub: 'kb_docs + Milvus superdad_kb',
    icon: Database, bg: 'bg-teal-50', fg: 'text-teal-600',
  },
  {
    label: 'Checkpoint 线程', value: a.value.checkpointThreads || 0, unit: '个',
    sub: 'AsyncPostgresSaver 持久化记忆',
    icon: UserCheck, bg: 'bg-violet-50', fg: 'text-violet-600',
  },
])

const intentsSorted = computed(() => (store.intents || []).slice().sort((x, y) => y.count - x.count))
const intentTotal = computed(() => (store.intents || []).reduce((s, i) => s + i.count, 0))
const intentOption = computed(() => ({
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 0,
    padding: [8, 12],
    textStyle: { color: '#e2e8f0', fontSize: 11 },
    formatter: (p) => `${p.name}<br/><b>${fmtInt(p.value)}</b> 轮 · ${p.percent}%`,
  },
  series: [
    {
      type: 'pie', radius: ['58%', '82%'], center: ['50%', '50%'], avoidLabelOverlap: false, padAngle: 2,
      itemStyle: { borderColor: '#fff', borderWidth: 1.5, borderRadius: 5 },
      label: { show: false }, labelLine: { show: false },
      data: (store.intents || []).map((i) => ({ name: i.name, value: i.count, itemStyle: { color: i.color } })),
    },
  ],
}))

const sources = computed(() => a.value.intentSources || [])
const nodes = computed(() => a.value.nodeCounts || [])
const nodeMax = computed(() => Math.max(1, ...nodes.value.map((n) => n.count)))
const tools = computed(() => a.value.toolTop || [])
const toolMax = computed(() => Math.max(1, ...tools.value.map((t) => t.count)))
const traces = computed(() => a.value.traces || [])
const traceTotal = computed(() => a.value.turnsTotal || 0)
</script>

<template>
  <div class="space-y-3.5">
    <!-- 指标卡 -->
    <div class="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
      <div v-for="m in metrics" :key="m.label" class="card flex items-center gap-3 p-3.5">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl" :class="m.bg">
          <component :is="m.icon" class="h-4 w-4" :class="m.fg" />
        </span>
        <div class="min-w-0">
          <div class="truncate text-[11px] text-slate-500">{{ m.label }}</div>
          <div class="mt-0.5 flex items-baseline gap-1">
            <span class="text-[20px] font-bold leading-none text-slate-900 tnum">{{ m.value }}</span>
            <span class="text-[10px] text-slate-400">{{ m.unit }}</span>
          </div>
          <div class="mt-1 truncate text-[9.5px] text-slate-400" :title="m.sub">{{ m.sub }}</div>
        </div>
      </div>
    </div>

    <!-- 三列分析 -->
    <div class="grid grid-cols-1 gap-3.5 xl:grid-cols-3">
      <!-- 意图分布 -->
      <section class="card overflow-hidden">
        <div class="card-head">
          <div>
            <div class="card-title">意图分布</div>
            <div class="card-sub mt-0.5">chat_messages.meta → intent · 共 {{ fmtInt(intentTotal) }} 轮</div>
          </div>
        </div>
        <div class="p-3">
          <template v-if="intentsSorted.length">
            <div class="flex items-center gap-3">
              <div class="h-[136px] w-[136px] shrink-0">
                <EChart :option="intentOption" height="136px" />
              </div>
              <div class="min-w-0 flex-1 space-y-1.5">
                <div v-for="i in intentsSorted" :key="i.key" class="flex items-center gap-1.5">
                  <span class="h-2 w-2 shrink-0 rounded-[3px]" :style="{ background: i.color }"></span>
                  <span class="min-w-0 flex-1 truncate text-[10.5px] text-slate-600">{{ i.name }}</span>
                  <span class="mono text-[10.5px] font-semibold text-slate-800">{{ i.count }}</span>
                  <span class="w-8 text-right text-[9.5px] text-slate-400">{{ intentTotal ? Math.round((i.count / intentTotal) * 100) : 0 }}%</span>
                </div>
              </div>
            </div>
          </template>
          <div v-else class="grid h-[150px] place-items-center text-[11px] text-slate-400">暂无对话</div>
        </div>
      </section>

      <!-- 意图来源 + 节点 -->
      <section class="card overflow-hidden">
        <div class="card-head">
          <div>
            <div class="card-title flex items-center gap-1.5"><Workflow class="h-3.5 w-3.5 text-violet-600" />编排节点与分类来源</div>
            <div class="card-sub mt-0.5">trace 中每个节点真实出现次数</div>
          </div>
        </div>
        <div class="space-y-3 p-3">
          <div>
            <div class="mb-1.5 text-[10px] font-medium text-slate-400">意图分类来源（intent_source）</div>
            <div class="flex flex-wrap gap-1.5">
              <span
                v-for="s in sources"
                :key="s.key"
                class="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium"
                :class="SOURCE_CLS[s.key] || SOURCE_CLS.none"
              >
                {{ s.label }} <b class="mono">{{ s.count }}</b>
                <span class="opacity-70">{{ s.pct }}%</span>
              </span>
              <span v-if="!sources.length" class="text-[10px] text-slate-400">暂无数据</span>
            </div>
          </div>
          <div>
            <div class="mb-1.5 text-[10px] font-medium text-slate-400">编排节点调用次数</div>
            <div class="space-y-1.5">
              <div v-for="n in nodes" :key="n.name" class="flex items-center gap-2">
                <span class="w-[74px] shrink-0 text-[10px] text-slate-500">{{ NODE_LABELS[n.name] || n.name }}</span>
                <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div class="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500" :style="{ width: Math.max(3, (n.count / nodeMax) * 100) + '%' }"></div>
                </div>
                <span class="mono w-7 shrink-0 text-right text-[10px] text-slate-600">{{ n.count }}</span>
              </div>
              <div v-if="!nodes.length" class="text-[10px] text-slate-400">暂无编排轨迹</div>
            </div>
          </div>
        </div>
      </section>

      <!-- 工具调用 -->
      <section class="card overflow-hidden">
        <div class="card-head">
          <div>
            <div class="card-title flex items-center gap-1.5"><Wrench class="h-3.5 w-3.5 text-emerald-600" />工具调用分布</div>
            <div class="card-sub mt-0.5">9 个真实工具 · 累计 {{ fmtInt(a.toolCalls || 0) }} 次</div>
          </div>
        </div>
        <div class="space-y-2 p-3">
          <div v-for="t in tools.slice(0, 9)" :key="t.name" class="flex items-center gap-2">
            <span class="w-[92px] shrink-0 truncate text-[10px] text-slate-600" :title="t.label">{{ t.label }}</span>
            <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" :style="{ width: Math.max(3, (t.count / toolMax) * 100) + '%' }"></div>
            </div>
            <span class="mono w-6 shrink-0 text-right text-[10px] font-semibold text-slate-700">{{ t.count }}</span>
          </div>
          <div v-if="!tools.length" class="grid h-[120px] place-items-center text-[11px] text-slate-400">还没有工具调用数据</div>
        </div>
      </section>
    </div>

    <!-- 最近调用链路 -->
    <section class="card overflow-hidden">
      <div class="card-head">
        <div>
          <div class="card-title flex items-center gap-1.5"><Sparkles class="h-3.5 w-3.5 text-blue-600" />最近真实调用链路</div>
          <div class="card-sub mt-0.5">来自 chat_messages.meta.trace · 最近 {{ traces.length }} / {{ fmtInt(traceTotal) }} 轮</div>
        </div>
        <span class="hidden items-center gap-1 text-[10.5px] text-slate-400 sm:flex">
          <Timer class="h-3 w-3" />每轮完整轨迹已随消息持久化
        </span>
      </div>
      <div v-if="traces.length" class="divide-y divide-slate-50">
        <div v-for="tr in traces" :key="tr.id" class="px-4 py-3 transition hover:bg-slate-50/60">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="mono text-[10px] text-slate-400">{{ tr.id }}</span>
            <span class="rounded-md bg-blue-50 px-1.5 py-[1px] text-[9.5px] font-semibold text-blue-700">{{ tr.intentLabel }}</span>
            <span class="rounded-md bg-slate-100 px-1.5 py-[1px] text-[9px] text-slate-500">{{ tr.intentSource }}</span>
            <span class="rounded-md bg-violet-50 px-1.5 py-[1px] text-[9px] text-violet-700">域 · {{ tr.domain }}</span>
            <span v-if="tr.awaitingConfirm" class="rounded-md bg-amber-50 px-1.5 py-[1px] text-[9px] font-medium text-amber-700">确认门挂起</span>
            <span v-if="tr.followup && !tr.awaitingConfirm" class="rounded-md bg-amber-50 px-1.5 py-[1px] text-[9px] text-amber-700">追问</span>
            <span class="ml-auto flex items-center gap-1.5 text-[9.5px] text-slate-400">
              <span class="font-medium text-slate-600">{{ tr.babyName }}</span>· {{ ago(tr.ts) }}
            </span>
          </div>

          <div class="mt-2 flex items-start gap-1.5 overflow-x-auto pb-0.5">
            <template v-for="(n, idx) in tr.nodes" :key="idx">
              <span
                class="shrink-0 rounded-lg border px-1.5 py-0.5 text-[9.5px] font-medium"
                :class="n === 'confirm' ? 'border-amber-200 bg-amber-50 text-amber-700' : n === 'execute' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : n === 'classify' ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-slate-50 text-slate-500'"
              >{{ NODE_LABELS[n] || n }}</span>
              <ArrowRight v-if="idx < tr.nodes.length - 1" class="mt-[3px] h-2.5 w-2.5 shrink-0 text-slate-300" />
            </template>
            <span v-if="!tr.nodes.length" class="text-[10px] text-slate-400">无轨迹</span>
          </div>

          <div v-if="tr.tools && tr.tools.length" class="mt-1.5 flex flex-wrap gap-1">
            <span
              v-for="tool in tr.tools"
              :key="tool"
              class="rounded-md bg-emerald-50 px-1.5 py-[1px] text-[9px] font-medium text-emerald-700"
            >{{ tool }}</span>
          </div>
          <div class="mt-1.5 line-clamp-1 text-[10.5px] text-slate-500">回复：{{ tr.reply || '（空）' }}</div>
        </div>
      </div>
      <div v-else class="grid h-[100px] place-items-center text-[11px] text-slate-400">还没有对话轨迹，去家长端聊一句</div>
    </section>
  </div>
</template>
