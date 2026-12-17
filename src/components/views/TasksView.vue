<script setup>
import { ref, computed } from 'vue'
import { store, toast, applyTasksSync } from '../../lib/store'
import { real } from '../../lib/realStore'
import { api } from '../../lib/api'
import { can, roleMeta } from '../../lib/roles'
import { timeAgo } from '../../lib/format'
import UiBadge from '../ui/UiBadge.vue'
import UiButton from '../ui/UiButton.vue'
import UiSelect from '../ui/UiSelect.vue'
import UiProgress from '../ui/UiProgress.vue'
import {
  LoaderCircle, CircleCheck, CircleX, RotateCw, Search, Lock, ShieldAlert, Inbox, CircleAlert,
  FileText, ShieldCheck, MessageCircle, RefreshCw, ListChecks,
} from 'lucide-vue-next'

const ago = (ts) => timeAgo(ts, store.clock)

const STATUS_META = {
  running: { label: '进行中', tone: 'amber', bar: 'amber' },
  success: { label: '已完成', tone: 'green', bar: 'emerald' },
  failed: { label: '失败', tone: 'red', bar: 'rose' },
}
const TYPE_TONE = {
  周报生成: 'violet',
  日报生成: 'sky',
  人工确认门: 'amber',
}
const STATUS_OPTIONS = [
  { value: 'running', label: '进行中 / 等待确认' },
  { value: 'success', label: '已完成' },
  { value: 'failed', label: '失败' },
]

const status = ref('')
const type = ref('')
const kw = ref('')
const busy = ref('')

const canRetry = computed(() => can(store.role, 'task.retry'))
const roleName = computed(() => roleMeta(store.role).label)

const typeOptions = computed(() =>
  Array.from(new Set((store.tasks || []).map((t) => t.type))).sort().map((v) => ({ value: v, label: v })),
)

const stats = computed(() => {
  const list = store.tasks || []
  const success = list.filter((t) => t.status === 'success').length
  const running = list.filter((t) => t.status === 'running').length
  const failed = list.filter((t) => t.status === 'failed').length
  const reports = list.filter((t) => t.kind === 'report').length
  const confirms = list.filter((t) => t.kind === 'confirm').length
  return { total: list.length, running, success, failed, reports, confirms }
})

const tiles = computed(() => [
  {
    label: '真实任务总数', value: stats.value.total, unit: '个', sub: `报告 ${stats.value.reports} · 确认门 ${stats.value.confirms}`,
    icon: ListChecks, bg: 'bg-blue-50', fg: 'text-blue-600',
  },
  {
    label: '进行中 / 等待确认', value: stats.value.running, unit: '个', sub: '确认门挂起等待家长在对话中确认',
    icon: LoaderCircle, bg: 'bg-amber-50', fg: 'text-amber-600', anim: 'animate-spin',
  },
  {
    label: '已完成', value: stats.value.success, unit: '个', sub: '报告已写入 daily_reports',
    icon: CircleCheck, bg: 'bg-emerald-50', fg: 'text-emerald-600',
  },
  {
    label: '失败', value: stats.value.failed, unit: '个', sub: '可重新生成报告任务',
    icon: CircleX, bg: 'bg-rose-50', fg: 'text-rose-600',
  },
])

const filtered = computed(() => {
  const k = kw.value.trim().toLowerCase()
  const rank = { running: 0, failed: 1, success: 2 }
  return (store.tasks || [])
    .filter((t) => !status.value || t.status === status.value)
    .filter((t) => !type.value || t.type === type.value)
    .filter((t) => {
      if (!k) return true
      const hay = `${t.id} ${t.type} ${t.babyName || ''} ${t.note || ''} ${t.error || ''} ${t.snippet || ''}`.toLowerCase()
      return hay.includes(k)
    })
    .slice()
    .sort((a, b) => rank[a.status] - rank[b.status] || new Date(b.createdAt) - new Date(a.createdAt))
})

function statusOf(t) {
  if (t.status === 'running' && t.kind === 'confirm') return { label: '等待确认', tone: 'amber', bar: 'amber' }
  return STATUS_META[t.status] || { label: t.status, tone: 'gray', bar: 'slate' }
}
function canRegenerate(t) {
  return t.kind === 'report'
}
function btnDisabled(t) {
  if (!canRegenerate(t)) return false
  return !canRetry.value || !!busy.value
}
function btnTitle(t) {
  if (!canRegenerate(t)) return '确认门任务由家长在手机端对话中确认，点击跳到手机对话'
  if (!canRetry.value) return `当前角色「${roleName.value}」没有「重新生成报告」权限`
  return '调用真实后端重新聚合 care_records 并生成报告（幂等写入 daily_reports）'
}

async function act(t) {
  if (!canRegenerate(t)) {
    real.tab = 'chat'
    toast('已切到家长端对话页，可在待确认操作条中确认或取消', 'info', 2600)
    return
  }
  if (btnDisabled(t)) return
  busy.value = t.id
  try {
    const res = await api(`/api/tasks/${t.id}/regenerate`, { method: 'POST' })
    if (res.tasks) applyTasksSync(res.tasks)
    toast(`报告任务 ${t.id} 已重新生成并写入 daily_reports`, 'success', 3000)
  } catch (e) {
    toast(e.message || '重新生成失败', 'error', 4600)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <div class="space-y-3.5">
    <!-- 统计 -->
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div v-for="t in tiles" :key="t.label" class="card flex items-center gap-3 p-3.5">
        <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl" :class="t.bg">
          <component :is="t.icon" class="h-4 w-4" :class="[t.fg, t.anim || '']" />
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

    <!-- 权限提示 -->
    <div v-if="!canRetry" class="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5">
      <Lock class="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
      <div class="text-[11.5px] leading-relaxed text-amber-800">
        当前角色「{{ roleName }}」没有「重新生成报告」权限，报告任务的重新生成按钮已禁用；服务端会拒绝越权请求（403）并写入审计日志。
      </div>
    </div>

    <!-- 筛选 -->
    <div class="card flex flex-wrap items-center gap-2 p-3">
      <UiSelect v-model="status" :options="STATUS_OPTIONS" placeholder="全部状态" />
      <UiSelect v-model="type" :options="typeOptions" placeholder="全部任务类型" />
      <div class="relative">
        <Search class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          v-model="kw"
          placeholder="搜索任务编号 / 类型 / 宝宝"
          class="h-8 w-[220px] rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-[12px] text-slate-700 transition placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
      </div>
      <span class="ml-auto flex items-center gap-1.5 text-[11px] text-slate-400">
        <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 live-dot"></span>
        共 <b class="font-semibold text-slate-600 tnum">{{ filtered.length }}</b> 个 · 来自 daily_reports 与 checkpoint 状态
      </span>
    </div>

    <!-- 任务列表 -->
    <section class="card overflow-hidden">
      <div class="hidden border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-[10.5px] font-medium text-slate-400 md:grid md:grid-cols-12 md:gap-3">
        <span class="md:col-span-5">任务</span>
        <span class="md:col-span-2">状态</span>
        <span class="md:col-span-2">进度</span>
        <span class="md:col-span-1">时间</span>
        <span class="md:col-span-2 text-right">操作</span>
      </div>

      <div v-if="!filtered.length" class="flex flex-col items-center gap-2 py-14 text-[12px] text-slate-400">
        <Inbox class="h-6 w-6 text-slate-200" />没有符合条件的任务
      </div>

      <div v-else class="divide-y divide-slate-50">
        <div
          v-for="t in filtered"
          :key="t.id"
          class="grid grid-cols-1 gap-2 px-4 py-3 transition hover:bg-slate-50/70 md:grid-cols-12 md:items-center md:gap-3"
        >
          <!-- 任务名 -->
          <div class="min-w-0 md:col-span-5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="grid h-5 w-5 place-items-center rounded-md" :class="t.kind === 'confirm' ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-600'">
                <component :is="t.kind === 'confirm' ? ShieldCheck : FileText" class="h-3 w-3" />
              </span>
              <span class="truncate text-[12.5px] font-medium text-slate-900">{{ t.type }}</span>
              <UiBadge :tone="TYPE_TONE[t.type] || 'gray'" size="sm">{{ t.type }}</UiBadge>
              <span class="text-[10.5px] text-slate-400">· {{ t.babyName }}</span>
            </div>
            <div class="mono mt-0.5 truncate text-[10px] text-slate-400">{{ t.id }}</div>
            <div v-if="t.note" class="mt-1 line-clamp-2 text-[10.5px] leading-snug text-slate-500">{{ t.note }}</div>
            <div v-if="t.error" class="mt-1 flex items-start gap-1 text-[10.5px] leading-snug text-rose-500">
              <CircleAlert class="mt-[1px] h-3 w-3 shrink-0" /><span>{{ t.error }}</span>
            </div>
          </div>

          <!-- 状态 -->
          <div class="md:col-span-2">
            <UiBadge :tone="statusOf(t).tone" size="sm" dot>{{ statusOf(t).label }}</UiBadge>
          </div>

          <!-- 进度 -->
          <div class="flex items-center gap-2 md:col-span-2">
            <div class="flex-1">
              <UiProgress :value="t.progress" :tone="statusOf(t).bar" height="6px" />
            </div>
            <span class="mono w-9 shrink-0 text-right text-[10.5px] text-slate-500 tnum">{{ t.progress }}%</span>
          </div>

          <!-- 时间 -->
          <div class="text-[10.5px] leading-relaxed md:col-span-1">
            <div class="text-slate-500">{{ ago(t.createdAt) }}</div>
            <div class="mono text-[9.5px] text-slate-400">{{ new Date(t.createdAt).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' }) }}</div>
          </div>

          <!-- 操作 -->
          <div class="flex items-center gap-2 md:col-span-2 md:justify-end">
            <UiButton
              v-if="t.kind === 'report'"
              size="xs"
              variant="outline"
              :disabled="btnDisabled(t)"
              :loading="busy === t.id"
              :title="btnTitle(t)"
              @click="act(t)"
            >
              <RotateCw v-if="busy !== t.id" class="h-3 w-3" />重新生成
            </UiButton>
            <UiButton v-else size="xs" variant="soft" :title="btnTitle(t)" @click="act(t)">
              <MessageCircle class="h-3 w-3" />去家长端
            </UiButton>
          </div>
        </div>
      </div>
    </section>

    <div class="flex items-center gap-1.5 px-1 text-[10.5px] text-slate-400">
      <ShieldAlert class="h-3 w-3" />
      「重新生成」会调用真实后端 POST /api/reports/generate 重新聚合 care_records 并写入 daily_reports；确认门任务由 LangGraph interrupt 挂起在 Postgres checkpoint。
    </div>
  </div>
</template>
