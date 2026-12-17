<script setup>
import { ref, computed } from 'vue'
import { store, toast } from '../../lib/store'
import { real, switchBaby } from '../../lib/realStore'
import { timeAgo } from '../../lib/format'
import UiBadge from '../ui/UiBadge.vue'
import UiSelect from '../ui/UiSelect.vue'
import {
  Users, UserCheck, ShieldAlert, UserMinus, Search, Lock, Baby, MessageCircle, ClipboardList,
  Syringe, Thermometer, ChevronRight, Inbox, Smartphone,
} from 'lucide-vue-next'

const ago = (ts) => timeAgo(ts, store.clock)

const STATUS_META = {
  active: { label: '活跃', tone: 'green' },
  silent: { label: '沉默', tone: 'gray' },
  risk: { label: '风险', tone: 'red' },
}
const STATUS_OPTIONS = [
  { value: 'active', label: '活跃' },
  { value: 'risk', label: '风险' },
  { value: 'silent', label: '沉默' },
]

const status = ref('')
const kw = ref('')

const stats = computed(() => {
  const list = store.users || []
  return {
    total: list.length,
    active: list.filter((f) => f.status === 'active').length,
    risk: list.filter((f) => f.status === 'risk').length,
    silent: list.filter((f) => f.status === 'silent').length,
  }
})

const tiles = computed(() => [
  {
    label: '宝宝档案总数', value: stats.value.total, unit: '份', sub: '来自 Postgres babies 表',
    icon: Baby, bg: 'bg-blue-50', fg: 'text-blue-600',
  },
  {
    label: '活跃宝宝', value: stats.value.active, unit: '位', sub: '24 小时内有记录或对话',
    icon: UserCheck, bg: 'bg-emerald-50', fg: 'text-emerald-600',
  },
  {
    label: '风险宝宝', value: stats.value.risk, unit: '位', sub: '疫苗逾期或近 7 天有发热',
    icon: ShieldAlert, bg: 'bg-rose-50', fg: 'text-rose-600',
  },
  {
    label: '沉默宝宝', value: stats.value.silent, unit: '位', sub: '超过 24 小时无活跃',
    icon: UserMinus, bg: 'bg-slate-100', fg: 'text-slate-500',
  },
])

const filtered = computed(() => {
  const k = kw.value.trim().toLowerCase()
  const rank = { risk: 0, active: 1, silent: 2 }
  return (store.users || [])
    .filter((f) => !status.value || f.status === status.value)
    .filter((f) => {
      if (!k) return true
      const hay = `${f.id} ${f.name} ${f.parentName} ${f.birthDate} ${f.genderText} ${f.ageText}`.toLowerCase()
      return hay.includes(k)
    })
    .slice()
    .sort((a, b) => rank[a.status] - rank[b.status] || new Date(b.lastActiveAt) - new Date(a.lastActiveAt))
})

function statusOf(f) {
  return STATUS_META[f.status] || { label: f.status, tone: 'gray' }
}
function viewInPhone(b) {
  if (!real.ready) {
    toast('真实后端尚未连接', 'error', 3000)
    return
  }
  switchBaby(b.babyId, { silent: true })
  real.tab = 'home'
  toast(`家长端已切换到「${b.name}」`, 'info', 2000)
}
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

    <!-- 脱敏权限提示 -->
    <div v-if="!store.usersCanContact" class="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5">
      <Lock class="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
      <div class="text-[11.5px] leading-relaxed text-amber-800">
        当前角色没有「查看完整账号」权限，家长账号已脱敏显示（只保留首尾字符）；服务端按 X-Role 返回脱敏字段。
      </div>
    </div>

    <!-- 筛选 -->
    <div class="card flex flex-wrap items-center gap-2 p-3">
      <UiSelect v-model="status" :options="STATUS_OPTIONS" placeholder="全部状态" />
      <div class="relative">
        <Search class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          v-model="kw"
          placeholder="搜索宝宝 / 账号 / 出生日期"
          class="h-8 w-[230px] rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-[12px] text-slate-700 transition placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
      </div>
      <span class="ml-auto flex items-center gap-1.5 text-[11px] text-slate-400">
        <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 live-dot"></span>
        共 <b class="font-semibold text-slate-600 tnum">{{ filtered.length }}</b> 份真实档案
      </span>
    </div>

    <!-- 宝宝卡片 -->
    <div v-if="filtered.length" class="grid grid-cols-1 gap-3 xl:grid-cols-2">
      <div v-for="b in filtered" :key="b.id" class="card p-4 transition hover:border-blue-200 hover:shadow-md">
        <div class="flex items-start gap-3">
          <span
            class="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-[14px] font-bold text-white shadow-sm"
            :class="b.gender === 'male' ? 'bg-gradient-to-br from-sky-500 to-blue-600' : 'bg-gradient-to-br from-rose-400 to-pink-500'"
          >{{ b.name.slice(0, 1) }}</span>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[14px] font-semibold text-slate-900">{{ b.name }}</span>
              <UiBadge tone="gray" size="sm">{{ b.genderText }}</UiBadge>
              <span class="text-[11px] text-slate-500">{{ b.ageText }}</span>
              <UiBadge :tone="statusOf(b).tone" size="sm" dot class="ml-auto">{{ statusOf(b).label }}</UiBadge>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] text-slate-500">
              <span class="flex items-center gap-1">
                家长账号
                <span class="mono rounded bg-slate-100 px-1.5 py-[1px] text-[10px] font-medium text-slate-700">{{ b.parentName }}</span>
                <Lock v-if="b.accountMasked" class="h-2.5 w-2.5 text-amber-500" title="已脱敏" />
              </span>
              <span>出生 {{ b.birthDate }}</span>
              <span>胎龄 {{ b.gestationalWeeks }} 周</span>
              <span>最近活跃 {{ ago(b.lastActiveAt) }}</span>
            </div>
          </div>
        </div>

        <!-- 风险提示 -->
        <div v-if="b.vaccineOverdue > 0 || b.fever7d > 0" class="mt-2.5 flex flex-wrap gap-1.5">
          <span v-if="b.vaccineOverdue > 0" class="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-700">
            <Syringe class="h-3 w-3" />疫苗逾期 {{ b.vaccineOverdue }} 剂
          </span>
          <span v-if="b.fever7d > 0" class="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-medium text-rose-600">
            <Thermometer class="h-3 w-3" />近 7 天高热记录 {{ b.fever7d }} 次
          </span>
        </div>

        <!-- 数据指标 -->
        <div class="mt-3 grid grid-cols-4 gap-1.5">
          <div class="rounded-xl bg-slate-50 px-2 py-2 text-center">
            <div class="text-[9px] text-slate-400">今日记录</div>
            <div class="mt-0.5 text-[15px] font-bold leading-none text-slate-800 tnum">{{ b.recordsToday }}</div>
            <div class="mt-1 text-[8.5px] text-slate-400">累计 {{ b.recordsTotal }}</div>
          </div>
          <div class="rounded-xl bg-slate-50 px-2 py-2 text-center">
            <div class="text-[9px] text-slate-400">今日对话</div>
            <div class="mt-0.5 text-[15px] font-bold leading-none text-slate-800 tnum">{{ b.chatToday }}</div>
            <div class="mt-1 text-[8.5px] text-slate-400">累计 {{ b.chatTotal }} 条</div>
          </div>
          <div class="rounded-xl bg-slate-50 px-2 py-2 text-center">
            <div class="text-[9px] text-slate-400">待接种疫苗</div>
            <div class="mt-0.5 text-[15px] font-bold leading-none tnum" :class="b.vaccinePending ? 'text-amber-600' : 'text-slate-800'">{{ b.vaccinePending }}</div>
            <div class="mt-1 text-[8.5px] text-slate-400">已完成 {{ b.vaccineDone }}</div>
          </div>
          <div class="rounded-xl bg-slate-50 px-2 py-2 text-center">
            <div class="text-[9px] text-slate-400">最近体温</div>
            <div class="mt-0.5 text-[15px] font-bold leading-none tnum" :class="b.fever7d ? 'text-rose-600' : 'text-slate-800'">{{ b.fever7d || '—' }}</div>
            <div class="mt-1 text-[8.5px] text-slate-400">近 7 天高热</div>
          </div>
        </div>

        <div class="mt-3 flex items-center justify-between border-t border-slate-50 pt-2.5">
          <span class="mono text-[9.5px] text-slate-400">{{ b.id }} · 建卡 {{ String(b.createdAt || '').slice(0, 10) }}</span>
          <button
            class="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[10.5px] font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
            @click="viewInPhone(b)"
          >
            <Smartphone class="h-3 w-3" />在家长端查看 <ChevronRight class="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
    <div v-else class="card flex flex-col items-center gap-2 py-14 text-[12px] text-slate-400">
      <Inbox class="h-6 w-6 text-slate-200" />没有符合条件的宝宝档案
    </div>
  </div>
</template>
