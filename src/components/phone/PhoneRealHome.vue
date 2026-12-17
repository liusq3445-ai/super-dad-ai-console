<script setup>
import { computed } from 'vue'
import {
  real,
  babyAge,
  babyGender,
  loadVaccines,
} from '../../lib/realStore'
import {
  Milk, Moon, Thermometer, ClipboardList, MessageCircle, Plus, Syringe, FileText, AlertTriangle,
  Clock, ChevronRight, Sparkles, Ruler, Droplets, CheckCircle2,
} from 'lucide-vue-next'

const emit = defineEmits(['nav'])

const todayStr = computed(() => {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
})
const todayRecords = computed(() => (real.records || []).filter((r) => r.day === todayStr.value))
const feedCount = computed(() => todayRecords.value.filter((r) => r.record_type === 'feeding').length)
const sleepText = computed(() => {
  const t = real.today
  if (!t || !t.sleep_min) return '0h'
  const h = Math.floor(t.sleep_min / 60)
  const m = t.sleep_min % 60
  return m ? `${h}h${m}m` : `${h}h`
})
const tempText = computed(() => {
  const t = real.today?.temp_max
  if (!t) return '—'
  return Number(t).toFixed(1)
})
const tempHot = computed(() => Number(real.today?.temp_max || 0) >= 37.5)

const nextVaccine = computed(() => {
  const list = (real.vaccines.items || []).filter((v) => v.status === 'pending').slice().sort((a, b) => a.days - b.days)
  return list[0] || null
})
const latestReport = computed(() => (real.reports || [])[0] || null)

const stats = computed(() => [
  {
    label: '今日奶量',
    value: Math.round(real.today?.feeding_ml || 0),
    unit: 'ml',
    sub: `喂养 ${feedCount.value} 次`,
    icon: Milk,
    cls: 'bg-white/15 text-white',
  },
  {
    label: '今日睡眠',
    value: sleepText.value,
    unit: '',
    sub: `夜醒 ${real.today?.wake_count || 0} 次`,
    icon: Moon,
    cls: 'bg-white/15 text-white',
  },
  {
    label: '最高体温',
    value: tempText.value,
    unit: real.today?.temp_max ? '℃' : '',
    sub: tempHot.value ? '体温偏高' : '正常范围',
    icon: Thermometer,
    cls: tempHot.value ? 'bg-rose-500/30 text-rose-100' : 'bg-white/15 text-white',
  },
  {
    label: '今日记录',
    value: real.today?.records || 0,
    unit: '条',
    sub: 'care_records',
    icon: ClipboardList,
    cls: 'bg-white/15 text-white',
  },
])

const REC_ICON = { feeding: Milk, sleep: Moon, temperature: Thermometer, growth: Ruler, diaper: Droplets, vaccine: Syringe, other: ClipboardList }
const REC_CLS = {
  feeding: 'bg-sky-50 text-sky-600',
  sleep: 'bg-violet-50 text-violet-600',
  temperature: 'bg-rose-50 text-rose-600',
  growth: 'bg-emerald-50 text-emerald-600',
  diaper: 'bg-amber-50 text-amber-600',
  vaccine: 'bg-teal-50 text-teal-600',
  other: 'bg-slate-100 text-slate-500',
}
function recTitle(r) {
  switch (r.record_type) {
    case 'feeding':
      return `${r.amount_ml != null ? Number(r.amount_ml) + ' ml' : '喂养'}${r.food_desc ? ' · ' + r.food_desc : ''}`
    case 'sleep':
      return `睡眠 ${r.duration_min ?? 0} 分钟${r.wake_count ? ` · 夜醒 ${r.wake_count} 次` : ''}`
    case 'temperature':
      return `体温 ${Number(r.temperature_c || 0).toFixed(1)}℃`
    case 'growth':
      return `身高 ${r.height_cm ?? '—'}cm · 体重 ${r.weight_kg ?? '—'}kg`
    case 'diaper':
      return r.stool_type || '大小便记录'
    case 'vaccine':
      return r.note || '疫苗接种'
    default:
      return r.note || '照护记录'
  }
}
const recentToday = computed(() => todayRecords.value.slice(0, 5))

function quick(kind) {
  if (kind === 'feed') {
    real.tab = 'chat'
    real.chat.input = '今天上午十点喂了 150ml 奶'
  } else if (kind === 'record') {
    real.tab = 'records'
    real.sheet = 'addRecord'
  } else if (kind === 'vaccine') {
    real.tab = 'vaccines'
  } else if (kind === 'report') {
    real.tab = 'reports'
  }
}
</script>

<template>
  <div class="space-y-2.5">
    <!-- 宝宝主卡 -->
    <div class="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-blue-600 via-blue-500 to-sky-400 px-3.5 pb-3 pt-3.5 text-white shadow-lg shadow-blue-600/25">
      <div class="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/15 blur-2xl"></div>
      <div class="relative flex items-start justify-between">
        <div class="min-w-0">
          <div class="text-[10px] text-white/70">当前宝宝</div>
          <div class="mt-0.5 flex items-center gap-1.5">
            <span class="text-[19px] font-bold leading-none">{{ real.baby?.name }}</span>
            <span class="rounded-full bg-white/20 px-1.5 py-[1px] text-[9px] font-medium">{{ babyGender(real.baby) }}</span>
          </div>
          <div class="mt-1 text-[10.5px] text-white/80">{{ babyAge(real.baby) }} · 胎龄 {{ real.baby?.gestational_weeks }} 周</div>
        </div>
        <span class="flex items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-[9.5px] text-white/85">
          <Sparkles class="h-2.5 w-2.5" />真实数据
        </span>
      </div>

      <div class="relative mt-3 grid grid-cols-2 gap-1.5">
        <div v-for="s in stats" :key="s.label" class="rounded-xl bg-white/10 px-2.5 py-2 backdrop-blur-sm ring-1 ring-white/10">
          <div class="flex items-center justify-between">
            <span class="text-[9px] text-white/70">{{ s.label }}</span>
            <component :is="s.icon" class="h-3 w-3 text-white/65" />
          </div>
          <div class="mt-0.5 flex items-baseline gap-0.5">
            <span class="text-[16px] font-bold leading-none tnum">{{ s.value }}</span>
            <span v-if="s.unit" class="text-[9px] text-white/70">{{ s.unit }}</span>
          </div>
          <div class="mt-0.5 truncate text-[8.5px] text-white/55">{{ s.sub }}</div>
        </div>
      </div>
    </div>

    <!-- 待确认提醒 -->
    <button
      v-if="real.state.waiting"
      class="flex w-full items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-left transition active:scale-[0.99]"
      @click="real.tab = 'chat'"
    >
      <span class="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-600">
        <AlertTriangle class="h-3.5 w-3.5" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-[11.5px] font-semibold text-amber-900">有写操作等待你确认</span>
        <span class="mt-0.5 block truncate text-[10px] text-amber-700">{{ real.state.pending?.message || '写操作已挂起在 checkpoint，确认后才会写入数据库' }}</span>
      </span>
      <ChevronRight class="h-3.5 w-3.5 shrink-0 text-amber-500" />
    </button>

    <!-- 快捷入口 -->
    <div class="grid grid-cols-4 gap-1.5">
      <button class="flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white py-2.5 shadow-sm transition hover:border-blue-200 hover:shadow" @click="quick('feed')">
        <span class="grid h-7 w-7 place-items-center rounded-xl bg-sky-50 text-sky-600"><Milk class="h-3.5 w-3.5" /></span>
        <span class="text-[10px] font-medium text-slate-600">记喂养</span>
      </button>
      <button class="flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white py-2.5 shadow-sm transition hover:border-blue-200 hover:shadow" @click="quick('record')">
        <span class="grid h-7 w-7 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><Plus class="h-3.5 w-3.5" /></span>
        <span class="text-[10px] font-medium text-slate-600">记一笔</span>
      </button>
      <button class="flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white py-2.5 shadow-sm transition hover:border-blue-200 hover:shadow" @click="quick('vaccine')">
        <span class="grid h-7 w-7 place-items-center rounded-xl bg-amber-50 text-amber-600"><Syringe class="h-3.5 w-3.5" /></span>
        <span class="text-[10px] font-medium text-slate-600">疫苗</span>
      </button>
      <button class="flex flex-col items-center gap-1 rounded-2xl border border-slate-100 bg-white py-2.5 shadow-sm transition hover:border-blue-200 hover:shadow" @click="quick('report')">
        <span class="grid h-7 w-7 place-items-center rounded-xl bg-violet-50 text-violet-600"><FileText class="h-3.5 w-3.5" /></span>
        <span class="text-[10px] font-medium text-slate-600">报告</span>
      </button>
    </div>

    <!-- 下一针疫苗 -->
    <div v-if="nextVaccine" class="flex items-center gap-2 rounded-2xl border border-slate-100 bg-white px-3 py-2.5 shadow-sm">
      <span class="grid h-7 w-7 shrink-0 place-items-center rounded-xl" :class="nextVaccine.overdue ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'">
        <Syringe class="h-3.5 w-3.5" />
      </span>
      <div class="min-w-0 flex-1">
        <div class="truncate text-[11px] font-semibold text-slate-800">下一针：{{ nextVaccine.name }} 第 {{ nextVaccine.dose }} 剂</div>
        <div class="mt-0.5 text-[9.5px] text-slate-400">
          应种 {{ nextVaccine.due_date }} ·
          <span :class="nextVaccine.overdue ? 'font-medium text-rose-500' : 'text-slate-500'">
            {{ nextVaccine.overdue ? `已逾期 ${Math.abs(nextVaccine.days)} 天` : `还有 ${nextVaccine.days} 天` }}
          </span>
        </div>
      </div>
      <button class="shrink-0 rounded-lg bg-slate-900 px-2 py-1 text-[9.5px] font-medium text-white transition hover:bg-slate-700" @click="real.tab = 'vaccines'">
        查看
      </button>
    </div>

    <!-- 今日时间线 -->
    <div class="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-1.5">
          <Clock class="h-3.5 w-3.5 text-blue-600" />
          <span class="text-[11.5px] font-semibold text-slate-800">今日照护时间线</span>
        </div>
        <button class="flex items-center gap-0.5 text-[10px] font-medium text-blue-600" @click="real.tab = 'records'">
          全部 <ChevronRight class="h-3 w-3" />
        </button>
      </div>

      <div v-if="recentToday.length" class="mt-2 space-y-1.5">
        <div v-for="r in recentToday" :key="r.id" class="flex items-center gap-2 rounded-xl bg-slate-50/70 px-2 py-1.5">
          <span class="grid h-6 w-6 shrink-0 place-items-center rounded-lg" :class="REC_CLS[r.record_type] || REC_CLS.other">
            <component :is="REC_ICON[r.record_type] || ClipboardList" class="h-3 w-3" />
          </span>
          <span class="min-w-0 flex-1 truncate text-[10.5px] text-slate-700">{{ recTitle(r) }}</span>
          <span class="mono shrink-0 text-[9px] text-slate-400">{{ r.time }}</span>
        </div>
      </div>
      <div v-else class="mt-2 rounded-xl border border-dashed border-slate-200 px-3 py-3 text-center">
        <p class="text-[10.5px] text-slate-400">今天还没有照护记录</p>
        <button class="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] font-medium text-white" @click="real.tab = 'chat'">
          <MessageCircle class="h-3 w-3" />跟 AI 说一句
        </button>
      </div>
    </div>

    <!-- 最近报告 -->
    <div v-if="latestReport" class="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-1.5">
          <FileText class="h-3.5 w-3.5 text-violet-600" />
          <span class="text-[11.5px] font-semibold text-slate-800">最近{{ latestReport.report_type === 'weekly' ? '周报' : '日报' }}</span>
        </div>
        <span class="text-[9px] text-slate-400">{{ latestReport.created_at }}</span>
      </div>
      <p class="mt-1.5 line-clamp-2 text-[10.5px] leading-relaxed text-slate-500">{{ latestReport.content }}</p>
      <button class="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-violet-600" @click="real.tab = 'reports'">
        查看完整报告 <ChevronRight class="h-3 w-3" />
      </button>
    </div>
  </div>
</template>
