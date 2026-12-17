<script setup>
import { ref, computed, watch } from 'vue'
import { store, toast, manualRefresh, applyReset, openConfirm } from '../../lib/store'
import { real, runScenario, refreshAll } from '../../lib/realStore'
import { can, roleMeta } from '../../lib/roles'
import { api } from '../../lib/api'
import { timeAgo } from '../../lib/format'
import {
  Server, Database, Cpu, Zap, BookOpen, Clock, ShieldCheck, Milk, Ruler, Thermometer,
  ShieldQuestion, FileBarChart, Play, LoaderCircle, RefreshCw, RotateCcw, ArrowRight,
  Activity, CheckCircle2, CircleAlert, WifiOff, Sparkles, ChevronRight, Lock,
} from 'lucide-vue-next'

const ago = (ts) => timeAgo(ts, store.clock)
const sys = computed(() => store.system || {})
const canOp = computed(() => can(store.role, 'phone.operate'))
const roleName = computed(() => roleMeta(store.role).label)
const reseting = ref(false)

// 疫苗确认门场景用当前宝宝真实待接种剂次构造，避免固定文案与库里对不上
const vaccinePrompt = computed(() => {
  const pending = (real.vaccines.items || []).filter((v) => v.status === 'pending').slice().sort((a, b) => a.days - b.days)
  if (pending.length) return `${pending[0].name}第${pending[0].dose}剂已经打了`
  return '水痘疫苗第1剂已经打了'
})

const SCENARIOS = computed(() => [
  {
    key: 'feed',
    title: '记录一次喂养',
    tag: 'care_record',
    icon: Milk,
    cls: 'bg-sky-50 text-sky-600',
    prompt: '今天上午十点喂了 150ml 奶',
    desc: '意图分类 → 规划 → create_care_record 写入 care_records',
  },
  {
    key: 'growth',
    title: '生长百分位评估',
    tag: 'growth',
    icon: Ruler,
    cls: 'bg-emerald-50 text-emerald-600',
    prompt: '刚量了身高 67.5 厘米，体重 7.8 公斤，发育怎么样',
    desc: '调用 compute_growth_percentile（WHO 参考表），数值不走 LLM',
  },
  {
    key: 'rag',
    title: 'RAG 知识问答',
    tag: 'knowledge',
    icon: BookOpen,
    cls: 'bg-teal-50 text-teal-600',
    prompt: '六个月宝宝能吃什么辅食',
    desc: 'Milvus 混合检索 + 月龄硬过滤，回答附知识库引用',
  },
  {
    key: 'fever',
    title: '体温异常记录',
    tag: 'care_record · 规则预警',
    icon: Thermometer,
    cls: 'bg-rose-50 text-rose-600',
    prompt: '宝宝刚才量了体温 38.9℃，有点烫',
    desc: '写入体温记录，控制台据此派生高热告警与事件日志',
  },
  {
    key: 'vaccine',
    title: '疫苗确认门（确认后才落库）',
    tag: 'interrupt · human-in-the-loop',
    icon: ShieldQuestion,
    cls: 'bg-amber-50 text-amber-600',
    prompt: vaccinePrompt.value,
    desc: '写操作挂起在 Postgres checkpoint，手机端确认后才更新 vaccine_plan',
  },
  {
    key: 'report',
    title: '生成今日日报',
    tag: 'analysis',
    icon: FileBarChart,
    cls: 'bg-violet-50 bg-violet-600/5 text-violet-600',
    prompt: '帮我生成今天的日报',
    desc: 'SQL 聚合指标 + 规则判定 + LLM 叙述，幂等写入 daily_reports',
  },
])

const activeKey = ref('')
watch(
  () => real.chat.sending,
  (v) => {
    if (!v) activeKey.value = ''
  },
)
function play(s) {
  if (!real.ready) {
    toast('真实后端尚未连接，请先启动 super-dad-ai（8001）', 'error', 4000)
    return
  }
  if (!canOp.value) {
    toast(`当前角色「${roleName.value}」没有「操作家长端」权限`, 'error', 3200)
    return
  }
  if (real.chat.sending) {
    toast('上一轮对话仍在生成中，请稍候', 'info', 2000)
    return
  }
  activeKey.value = s.key
  runScenario(s.prompt)
}

const systemRows = computed(() => {
  const s = sys.value
  return [
    {
      icon: Server,
      label: '真实 FastAPI 后端',
      ok: !!s.api?.ok,
      value: s.api?.ok ? s.realApi || s.api?.url : '未连接',
      sub: s.api?.ok ? '127.0.0.1:8001' : s.api?.error || '请先启动 run.py 8001',
    },
    {
      icon: Database,
      label: 'PostgreSQL 业务库',
      ok: !!s.db?.ok && s.db?.consolePool !== false,
      value: `${s.db?.host || '—'}:${s.db?.port || 5432}/${s.db?.database || 'superdad'}`,
      sub: s.db?.ok ? '监控台直连查询' : s.db?.error || '连接失败',
    },
    {
      icon: Cpu,
      label: 'LLM 大模型',
      ok: !!s.llm?.ok,
      value: `${s.llm?.provider || '—'} · ${s.llm?.model || '—'}`,
      sub: s.llm?.ok ? '健康检查通过' : '不可用',
    },
    {
      icon: Zap,
      label: '意图分类模型',
      ok: !!s.intent?.ok,
      value: s.intent?.ok ? 'BERT ONNX 已加载' : '降级 LLM / 规则',
      sub: s.intent?.threshold != null ? `置信阈值 ${s.intent.threshold}` : '',
    },
    {
      icon: BookOpen,
      label: 'RAG 向量检索',
      ok: !!s.rag?.ok,
      value: s.rag?.ok ? `${s.rag?.collection || 'superdad_kb'} · Milvus` : '降级 PG 关键词',
      sub: s.rag?.embed_model || '',
    },
    {
      icon: ShieldCheck,
      label: 'Checkpoint 持久化',
      ok: !!s.checkpoint?.ok,
      value: s.checkpoint?.threads != null ? `${s.checkpoint.threads} 个活跃线程` : '—',
      sub: 'AsyncPostgresSaver · 跨重启可恢复',
    },
    {
      icon: Clock,
      label: '日报调度器',
      ok: !!s.scheduler?.enabled,
      value: s.scheduler?.next_run ? `下次 ${s.scheduler.next_run}` : '未启用',
      sub: s.scheduler?.cron ? `每日 ${s.scheduler.cron}` : '',
    },
  ]
})

const activity = computed(() => store.activity)
const history = computed(() => (store.activities || []).slice(1, 5))
const toneCls = (tone) => (tone === 'good' ? 'bg-emerald-50 text-emerald-700' : tone === 'bad' ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500')

async function doRefresh() {
  await manualRefresh()
  // 顺带刷新家长端真实数据
  try {
    await refreshAll()
  } catch {
    /* ignore */
  }
}

function resetConsole() {
  if (reseting.value) return
  openConfirm({
    title: '重置控制台状态？',
    message: '将清空告警处置记录（console_alert_states）与审计日志（console_audits）。真实业务数据（宝宝、记录、疫苗、对话、报告）完全不受影响。',
    confirmText: '重置控制台',
    danger: false,
    onConfirm: async () => {
      reseting.value = true
      try {
        await api('/api/admin/reset', { method: 'POST', body: {} })
        await applyReset(true)
      } catch (e) {
        toast(e.message || '重置失败', 'error', 4000)
      } finally {
        reseting.value = false
      }
    },
  })
}
</script>

<template>
  <aside class="hidden w-[294px] shrink-0 flex-col overflow-y-auto border-r border-slate-200/80 bg-[#f7f9fc] px-3 py-3 lg:flex xl:w-[316px]">
    <!-- 标题 -->
    <div class="flex items-start justify-between gap-2">
      <div>
        <div class="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900">
          <Sparkles class="h-3.5 w-3.5 text-blue-600" />真实接入 · 体验引导
        </div>
        <p class="mt-1 text-[10.5px] leading-relaxed text-slate-500">
          没有固定脚本：右侧家长端的自由对话、记录与报告全部走真实接口并落库，左侧同步真实数据变化。
        </p>
      </div>
      <span class="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700">LIVE DB</span>
    </div>

    <div
      v-if="!canOp"
      class="mt-2.5 flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10px] leading-snug text-amber-800"
    >
      <Lock class="mt-[1px] h-3 w-3 shrink-0" />
      <span>当前角色「{{ roleName }}」为只读视角：家长端对话与写入会被服务端拒绝并记入审计。</span>
    </div>

    <!-- 系统接入状态 -->
    <section class="card mt-3 overflow-hidden">
      <div class="flex items-center justify-between border-b border-slate-100 px-3 py-2">
        <span class="text-[11px] font-semibold text-slate-700">真实系统状态</span>
        <span class="flex items-center gap-1 text-[9px] text-slate-400">
          <span class="h-1.5 w-1.5 rounded-full live-dot" :class="sys.api?.ok && sys.db?.ok ? 'bg-emerald-500' : 'bg-rose-500'"></span>
          {{ sys.api?.ok && sys.db?.ok ? '全链路正常' : '部分异常' }}
        </span>
      </div>
      <div class="divide-y divide-slate-50">
        <div v-for="r in systemRows" :key="r.label" class="flex items-start gap-2 px-3 py-1.5">
          <span class="mt-[1px] grid h-5 w-5 shrink-0 place-items-center rounded-md" :class="r.ok ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'">
            <component :is="r.ok ? r.icon : WifiOff" class="h-3 w-3" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1">
              <span class="text-[10.5px] font-medium text-slate-700">{{ r.label }}</span>
              <span class="h-1 w-1 rounded-full" :class="r.ok ? 'bg-emerald-500' : 'bg-rose-500'"></span>
            </div>
            <div class="mono truncate text-[9.5px] text-slate-500">{{ r.value }}</div>
            <div v-if="r.sub" class="truncate text-[9px] text-slate-400">{{ r.sub }}</div>
          </div>
        </div>
      </div>
      <div v-if="sys.api && !sys.api.ok" class="border-t border-rose-100 bg-rose-50/70 px-3 py-2">
        <div class="flex items-center gap-1 text-[10px] font-medium text-rose-700"><CircleAlert class="h-3 w-3" />真实后端未启动</div>
        <code class="mono mt-1 block rounded-lg bg-slate-900 px-2 py-1.5 text-[9px] leading-relaxed text-emerald-300">
          cd E:\Show-demo\super-dad-ai\backend<br />
          .venv\Scripts\python.exe run.py 8001
        </code>
      </div>
    </section>

    <!-- 体验场景 -->
    <section class="mt-3">
      <div class="mb-1.5 flex items-center justify-between px-0.5">
        <span class="text-[11px] font-semibold text-slate-700">真实场景 · 一键发给 AI</span>
        <span class="text-[9px] text-slate-400">点击后在手机端真实执行</span>
      </div>
      <div class="space-y-1.5">
        <button
          v-for="s in SCENARIOS"
          :key="s.key"
          class="group w-full rounded-2xl border bg-white px-2.5 py-2 text-left shadow-sm transition disabled:cursor-not-allowed disabled:opacity-55"
          :class="activeKey === s.key ? 'border-blue-400 ring-2 ring-blue-500/10' : 'border-slate-200/80 hover:border-blue-300 hover:shadow'"
          :disabled="!real.ready || real.chat.sending || !canOp"
          @click="play(s)"
        >
          <div class="flex items-center gap-2">
            <span class="grid h-7 w-7 shrink-0 place-items-center rounded-xl" :class="s.cls">
              <LoaderCircle v-if="activeKey === s.key && real.chat.sending" class="h-3.5 w-3.5 animate-spin" />
              <component v-else :is="s.icon" class="h-3.5 w-3.5" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="truncate text-[11px] font-semibold text-slate-800">{{ s.title }}</span>
              </div>
              <div class="mono truncate text-[8.5px] text-slate-400">{{ s.tag }}</div>
            </div>
            <span
              class="shrink-0 rounded-lg px-1.5 py-1 text-[9px] font-medium transition"
              :class="activeKey === s.key ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500 group-hover:bg-blue-50 group-hover:text-blue-700'"
            >
              <LoaderCircle v-if="activeKey === s.key && real.chat.sending" class="h-2.5 w-2.5 animate-spin" />
              <Play v-else class="h-2.5 w-2.5" />
            </span>
          </div>
          <div class="mt-1.5 rounded-lg bg-slate-50 px-2 py-1 text-[9.5px] leading-snug text-slate-500">
            “{{ s.prompt }}”
          </div>
          <div class="mt-1 text-[9px] leading-snug text-slate-400">{{ s.desc }}</div>
        </button>
      </div>
    </section>

    <!-- 实时数据变化 -->
    <section class="card mt-3 overflow-hidden">
      <div class="flex items-center justify-between border-b border-slate-100 px-3 py-2">
        <span class="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
          <Activity class="h-3.5 w-3.5 text-blue-600" />实时数据变化
        </span>
        <span v-if="activity" class="text-[9px] text-slate-400">{{ ago(activity.ts) }}</span>
      </div>
      <div v-if="activity" class="px-3 py-2">
        <div class="flex items-start gap-1.5">
          <CheckCircle2 class="mt-[1px] h-3.5 w-3.5 shrink-0 text-emerald-500" />
          <div class="text-[10.5px] font-semibold leading-snug text-slate-800">{{ activity.headline }}</div>
        </div>
        <div class="mt-2 space-y-1">
          <div v-for="d in activity.deltas" :key="d.key" class="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2 py-1">
            <span class="min-w-0 flex-1 truncate text-[9.5px] text-slate-500">{{ d.label }}</span>
            <span class="mono text-[9.5px] text-slate-400">{{ d.beforeText }} →</span>
            <span class="mono text-[10px] font-semibold text-slate-800">{{ d.afterText }}</span>
            <span class="shrink-0 rounded px-1 py-[1px] text-[8.5px] font-semibold" :class="toneCls(d.tone)">{{ d.deltaText }}</span>
          </div>
        </div>
        <div class="mt-1.5 text-[8.5px] leading-snug text-slate-400">由监控台轮询 PostgreSQL 真实聚合字段直接对比得出</div>
      </div>
      <div v-else class="px-3 py-3 text-center">
        <p class="text-[10px] leading-relaxed text-slate-400">
          还没有操作记录。<br />在右侧家长端发一句话、记一笔或生成报告，这里会显示数据库真实变化的字段。
        </p>
      </div>
      <div v-if="history.length" class="border-t border-slate-100 px-3 py-2">
        <div class="mb-1 text-[9px] font-medium text-slate-400">最近变化</div>
        <div class="space-y-1">
          <button
            v-for="(h, i) in history"
            :key="i"
            class="flex w-full items-center gap-1.5 text-left"
            @click="store.activity = h"
          >
            <span class="h-1 w-1 shrink-0 rounded-full bg-slate-300"></span>
            <span class="min-w-0 flex-1 truncate text-[9.5px] text-slate-500">{{ h.headline }}</span>
            <span class="shrink-0 text-[8.5px] text-slate-400">{{ ago(h.ts) }}</span>
          </button>
        </div>
      </div>
    </section>

    <!-- 底部操作 -->
    <div class="mt-3 grid grid-cols-2 gap-1.5">
      <button
        class="flex h-8 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[10.5px] font-medium text-slate-600 shadow-sm transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
        :disabled="store.refreshing"
        @click="doRefresh()"
      >
        <RefreshCw class="h-3 w-3" :class="store.refreshing ? 'animate-spin' : ''" />刷新数据
      </button>
      <button
        class="flex h-8 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[10.5px] font-medium text-slate-600 shadow-sm transition hover:border-rose-300 hover:text-rose-600 disabled:opacity-50"
        :disabled="reseting"
        @click="resetConsole()"
      >
        <RotateCcw class="h-3 w-3" />重置控制台
      </button>
    </div>
    <p class="mt-2 pb-1 text-center text-[9px] leading-relaxed text-slate-400">
      数据源：{{ sys.db?.host }}:{{ sys.db?.port }}/{{ sys.db?.database }} · 直连查询，无 Mock 快照
    </p>
  </aside>
</template>
