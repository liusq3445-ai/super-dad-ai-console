<script setup>
import { ref, computed } from 'vue'
import { store, toast, applyAlert, applyKpis } from '../../lib/store'
import { api } from '../../lib/api'
import { can, roleMeta, ROLE_MAP } from '../../lib/roles'
import { timeAgo } from '../../lib/format'
import UiBadge from '../ui/UiBadge.vue'
import UiButton from '../ui/UiButton.vue'
import UiSelect from '../ui/UiSelect.vue'
import {
  Siren, TriangleAlert, Info, Search, Lock, Check, CheckCheck, Inbox, CircleCheck, LoaderCircle,
} from 'lucide-vue-next'

const ago = (ts) => timeAgo(ts, store.clock)

const LEVEL = {
  critical: { label: '严重', tone: 'red', icon: Siren, cls: 'bg-rose-50 text-rose-600', bar: 'bg-rose-500' },
  warning: { label: '警告', tone: 'amber', icon: TriangleAlert, cls: 'bg-amber-50 text-amber-600', bar: 'bg-amber-400' },
  info: { label: '提示', tone: 'sky', icon: Info, cls: 'bg-sky-50 text-sky-600', bar: 'bg-sky-400' },
}
const STATUS = {
  open: { label: '待处理', tone: 'red' },
  acked: { label: '处理中', tone: 'amber' },
  resolved: { label: '已关闭', tone: 'green' },
}
const LEVEL_OPTIONS = [
  { value: 'critical', label: '严重' },
  { value: 'warning', label: '警告' },
  { value: 'info', label: '提示' },
]

const tab = ref('all')
const level = ref('')
const kw = ref('')
const busy = ref('')

const canAck = computed(() => can(store.role, 'alert.ack'))
const canResolve = computed(() => can(store.role, 'alert.resolve'))
const roleName = computed(() => roleMeta(store.role).label)

const counts = computed(() => {
  const c = { all: store.alerts.length, open: 0, acked: 0, resolved: 0 }
  for (const a of store.alerts) c[a.status] = (c[a.status] || 0) + 1
  return c
})
const criticalOpen = computed(() => store.alerts.filter((a) => a.status === 'open' && a.level === 'critical').length)

const TABS = computed(() => [
  { key: 'all', label: '全部' },
  { key: 'open', label: '待处理' },
  { key: 'acked', label: '处理中' },
  { key: 'resolved', label: '已关闭' },
])

const tiles = computed(() => [
  {
    label: '待处理告警', value: counts.value.open, unit: '条', sub: `${criticalOpen.value} 条严重级别`,
    icon: Siren, bg: 'bg-rose-50', fg: 'text-rose-600',
  },
  {
    label: '处理中', value: counts.value.acked, unit: '条', sub: '已确认，等待闭环',
    icon: LoaderCircle, bg: 'bg-amber-50', fg: 'text-amber-600',
  },
  {
    label: '已关闭', value: counts.value.resolved, unit: '条', sub: '已完成处置闭环',
    icon: CircleCheck, bg: 'bg-emerald-50', fg: 'text-emerald-600',
  },
  {
    label: '告警总量', value: counts.value.all, unit: '条', sub: '含已确认与已关闭告警',
    icon: Inbox, bg: 'bg-slate-100', fg: 'text-slate-500',
  },
])

const filtered = computed(() => {
  const k = kw.value.trim().toLowerCase()
  const rank = { open: 0, acked: 1, resolved: 2 }
  return store.alerts
    .filter((a) => tab.value === 'all' || a.status === tab.value)
    .filter((a) => !level.value || a.level === level.value)
    .filter((a) => {
      if (!k) return true
      const hay = `${a.id} ${a.title} ${a.detail} ${a.babyName || ''} ${a.deviceCode || ''} ${a.source}`.toLowerCase()
      return hay.includes(k)
    })
    .slice()
    .sort((a, b) => rank[a.status] - rank[b.status] || new Date(b.createdAt) - new Date(a.createdAt))
})

function roleLabel(r) {
  if (!r) return '—'
  if (r === 'system') return '系统'
  return ROLE_MAP[r]?.short || r
}
function ackTitle(a) {
  if (!canAck.value) return `当前角色「${roleName.value}」没有「确认告警」权限`
  if (a.status === 'acked') return '该告警已被确认，正在处理中'
  if (a.status === 'resolved') return '该告警已关闭'
  return '将告警标记为「处理中」'
}
function resolveTitle(a) {
  if (!canResolve.value) return `当前角色「${roleName.value}」没有「关闭告警」权限`
  if (a.status === 'resolved') return '该告警已关闭'
  return '关闭告警并完成处置闭环'
}

async function act(a, action) {
  if (busy.value) return
  busy.value = `${a.id}:${action}`
  try {
    const res = await api(`/api/alerts/${a.id}/${action}`, { method: 'POST' })
    if (res.alert) applyAlert(res.alert)
    if (res.kpis) applyKpis(res.kpis)
    toast(
      action === 'ack' ? `已确认告警 ${a.id} · 转入处理中` : `告警 ${a.id} 已关闭，处置闭环完成`,
      'success',
      2600,
    )
  } catch (e) {
    toast(e.message || '操作失败', 'error', 4200)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <div class="space-y-3.5">
    <!-- 概览统计 -->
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

    <!-- 权限提示 -->
    <div
      v-if="!canAck || !canResolve"
      class="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5"
    >
      <Lock class="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
      <div class="text-[11.5px] leading-relaxed text-amber-800">
        当前角色「{{ roleName }}」仅可查看告警，
        <template v-if="!canAck">「确认告警」</template>
        <template v-if="!canAck && !canResolve">与</template>
        <template v-if="!canResolve">「关闭告警」</template>
        操作已受限；服务端中间件会拒绝越权请求（403）并写入审计日志。
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="card flex flex-wrap items-center gap-2 p-3">
      <div class="flex rounded-lg bg-slate-100 p-0.5">
        <button
          v-for="t in TABS"
          :key="t.key"
          class="flex h-7 items-center gap-1 rounded-md px-3 text-[11.5px] font-medium transition"
          :class="tab === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'"
          @click="tab = t.key"
        >
          {{ t.label }}
          <span
            class="rounded-full px-1 text-[10px] leading-[15px] tnum"
            :class="tab === t.key ? 'bg-blue-50 text-blue-600' : 'bg-slate-200/70 text-slate-500'"
          >{{ counts[t.key] }}</span>
        </button>
      </div>
      <div class="ml-auto flex flex-wrap items-center gap-2">
        <UiSelect v-model="level" :options="LEVEL_OPTIONS" placeholder="全部级别" />
        <div class="relative">
          <Search class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            v-model="kw"
            placeholder="搜索编号 / 标题 / 宝宝 / 来源"
            class="h-8 w-[236px] rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-[12px] text-slate-700 transition placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
      </div>
    </div>

    <!-- 告警列表 -->
    <div class="space-y-2">
      <div v-if="!filtered.length" class="card flex flex-col items-center gap-2 py-14 text-[12px] text-slate-400">
        <Inbox class="h-6 w-6 text-slate-200" />
        没有符合条件的告警
      </div>

      <article
        v-for="a in filtered"
        :key="a.id"
        class="card relative overflow-hidden p-3.5 pl-4 transition hover:shadow-md"
        :class="a.status === 'resolved' ? 'bg-slate-50/60' : ''"
      >
        <div class="absolute inset-y-0 left-0 w-[3px]" :class="LEVEL[a.level]?.bar || 'bg-slate-300'"></div>
        <div class="flex flex-wrap items-start gap-3">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl" :class="LEVEL[a.level]?.cls">
            <component :is="LEVEL[a.level]?.icon" class="h-4 w-4" />
          </span>

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <h3 class="text-[13px] font-semibold leading-snug text-slate-900">{{ a.title }}</h3>
              <UiBadge :tone="LEVEL[a.level]?.tone || 'gray'" size="sm">{{ LEVEL[a.level]?.label }}</UiBadge>
              <UiBadge :tone="STATUS[a.status]?.tone || 'gray'" size="sm" dot>{{ STATUS[a.status]?.label || a.status }}</UiBadge>
            </div>
            <p class="mt-1 text-[11.5px] leading-relaxed text-slate-500">{{ a.detail }}</p>
            <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-400">
              <span class="mono font-medium text-slate-500">{{ a.id }}</span>
              <span>来源 · {{ a.source }}</span>
              <span v-if="a.babyName">宝宝 · {{ a.babyName }}</span>
              <span v-if="a.deviceCode" class="mono">设备 · {{ a.deviceCode }}</span>
              <span>{{ ago(a.createdAt) }}创建</span>
              <span v-if="a.ackedBy" class="text-amber-600/90">由 {{ roleLabel(a.ackedBy) }} 确认于 {{ ago(a.ackedAt) }}</span>
              <span v-if="a.resolvedBy" class="text-emerald-600/90">由 {{ roleLabel(a.resolvedBy) }} 关闭于 {{ ago(a.resolvedAt) }}</span>
            </div>
          </div>

          <div class="flex shrink-0 flex-wrap items-center gap-2 self-center">
            <UiButton
              size="sm"
              variant="outline"
              :disabled="a.status !== 'open' || !canAck"
              :loading="busy === a.id + ':ack'"
              :title="ackTitle(a)"
              @click="act(a, 'ack')"
            >
              <Check v-if="busy !== a.id + ':ack'" class="h-3.5 w-3.5" />确认处理
            </UiButton>
            <UiButton
              size="sm"
              :variant="a.status === 'resolved' ? 'outline' : 'primary'"
              :disabled="a.status === 'resolved' || !canResolve"
              :loading="busy === a.id + ':resolve'"
              :title="resolveTitle(a)"
              @click="act(a, 'resolve')"
            >
              <CheckCheck v-if="busy !== a.id + ':resolve'" class="h-3.5 w-3.5" />关闭告警
            </UiButton>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
