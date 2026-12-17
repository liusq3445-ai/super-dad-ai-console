<script setup>
import { reactive, computed, watch } from 'vue'
import {
  real,
  addRecord,
  deleteRecord,
  RECORD_TYPES,
} from '../../lib/realStore'
import { store } from '../../lib/store'
import { can } from '../../lib/roles'
import {
  Milk, Moon, Thermometer, Ruler, Droplets, Syringe, ClipboardList, Plus, Trash2, LoaderCircle, X, CalendarDays, ChevronDown,
} from 'lucide-vue-next'

const canOp = computed(() => can(store.role, 'phone.operate'))

const ICONS = { feeding: Milk, sleep: Moon, temperature: Thermometer, growth: Ruler, diaper: Droplets, vaccine: Syringe, other: ClipboardList }
const CLS = {
  feeding: 'bg-sky-50 text-sky-600',
  sleep: 'bg-violet-50 text-violet-600',
  temperature: 'bg-rose-50 text-rose-600',
  growth: 'bg-emerald-50 text-emerald-600',
  diaper: 'bg-amber-50 text-amber-600',
  vaccine: 'bg-teal-50 text-teal-600',
  other: 'bg-slate-100 text-slate-500',
}

const filterList = computed(() => {
  const counts = {}
  for (const r of real.records) counts[r.record_type] = (counts[r.record_type] || 0) + 1
  return [
    { key: 'all', label: '全部', n: real.records.length },
    ...Object.entries(RECORD_TYPES).filter(([k]) => counts[k]).map(([k, v]) => ({ key: k, label: v.label, n: counts[k] })),
  ]
})
const filtered = computed(() => (real.filter === 'all' ? real.records : real.records.filter((r) => r.record_type === real.filter)))

function dayLabel(day) {
  const now = new Date()
  const p = (n) => String(n).padStart(2, '0')
  const today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
  const y = new Date(now.getTime() - 86400000)
  const yest = `${y.getFullYear()}-${p(y.getMonth() + 1)}-${p(y.getDate())}`
  if (day === today) return '今天'
  if (day === yest) return '昨天'
  return day.slice(5)
}
const groups = computed(() => {
  const map = new Map()
  for (const r of filtered.value) {
    if (!map.has(r.day)) map.set(r.day, [])
    map.get(r.day).push(r)
  }
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([day, items]) => ({ day, label: dayLabel(day), items }))
})

function recTitle(r) {
  switch (r.record_type) {
    case 'feeding':
      return r.amount_ml != null ? `${Number(r.amount_ml)} ml${r.food_desc ? ' · ' + r.food_desc : ''}` : r.food_desc || '喂养'
    case 'sleep':
      return `${r.duration_min ?? 0} 分钟${r.wake_count ? ` · 夜醒 ${r.wake_count} 次` : ''}`
    case 'temperature':
      return `体温 ${Number(r.temperature_c || 0).toFixed(1)}℃`
    case 'growth':
      return `身高 ${r.height_cm ?? '—'}cm · 体重 ${r.weight_kg ?? '—'}kg${r.head_cm ? ` · 头围 ${r.head_cm}cm` : ''}`
    case 'diaper':
      return r.stool_type || '大小便记录'
    case 'vaccine':
      return r.note || '疫苗接种'
    default:
      return r.note || '照护记录'
  }
}
function recSub(r) {
  if (r.record_type === 'temperature' && Number(r.temperature_c) >= 38.5) return '超过 38.5℃ 高热阈值'
  if (r.record_type === 'temperature' && Number(r.temperature_c) >= 37.5) return '体温偏高，持续观察'
  return ''
}
function recLabel(r) {
  return `${RECORD_TYPES[r.record_type]?.label || r.record_type} ${recTitle(r)}`
}

// ---------- 新增记录表单
const form = reactive({
  type: 'feeding',
  amount_ml: '',
  food_desc: '',
  duration_min: '',
  wake_count: '',
  temperature_c: '',
  height_cm: '',
  weight_kg: '',
  head_cm: '',
  stool_type: '',
  note: '',
  occurred_at: '',
  err: '',
})
const submitting = reactive({ on: false })
const TYPE_OPTIONS = [
  { key: 'feeding', label: '喂养' },
  { key: 'sleep', label: '睡眠' },
  { key: 'temperature', label: '体温' },
  { key: 'growth', label: '生长' },
  { key: 'diaper', label: '大小便' },
  { key: 'other', label: '其他' },
]
watch(
  () => real.sheet,
  (v) => {
    if (v === 'addRecord') {
      Object.assign(form, {
        type: 'feeding', amount_ml: '', food_desc: '', duration_min: '', wake_count: '',
        temperature_c: '', height_cm: '', weight_kg: '', head_cm: '', stool_type: '', note: '', occurred_at: '', err: '',
      })
    }
  },
)
function openForm() {
  if (!canOp.value) return
  real.sheet = 'addRecord'
}
const num = (v) => (v === '' || v == null ? null : Number(v))
async function submit() {
  if (submitting.on) return
  form.err = ''
  const t = form.type
  const payload = { record_type: t }
  if (form.occurred_at) payload.occurred_at = new Date(form.occurred_at).toISOString()
  if (t === 'feeding') {
    if (!form.amount_ml && !form.food_desc) return (form.err = '请填写奶量或食物描述')
    payload.amount_ml = num(form.amount_ml)
    payload.food_desc = form.food_desc.trim() || null
  } else if (t === 'sleep') {
    if (!form.duration_min) return (form.err = '请填写睡眠时长（分钟）')
    payload.duration_min = num(form.duration_min)
    payload.wake_count = num(form.wake_count) || 0
  } else if (t === 'temperature') {
    if (!form.temperature_c) return (form.err = '请填写体温（℃）')
    payload.temperature_c = num(form.temperature_c)
  } else if (t === 'growth') {
    if (!form.height_cm && !form.weight_kg) return (form.err = '身高、体重至少填一项')
    payload.height_cm = num(form.height_cm)
    payload.weight_kg = num(form.weight_kg)
    payload.head_cm = num(form.head_cm)
  } else if (t === 'diaper') {
    if (!form.stool_type.trim()) return (form.err = '请填写大小便描述')
    payload.stool_type = form.stool_type.trim()
  } else {
    if (!form.note.trim()) return (form.err = '请填写备注')
    payload.note = form.note.trim()
  }
  submitting.on = true
  try {
    const ok = await addRecord(payload)
    if (!ok) form.err = '写入失败，请稍后重试'
  } finally {
    submitting.on = false
  }
}
</script>

<template>
  <div class="space-y-2.5">
    <!-- 头部 -->
    <div class="flex items-center justify-between">
      <div>
        <div class="text-[12px] font-semibold text-slate-800">照护记录</div>
        <div class="mt-0.5 text-[9.5px] text-slate-400">近 7 天 · 来自 care_records 表 · 共 {{ real.records.length }} 条</div>
      </div>
      <button
        class="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[10.5px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40"
        :class="real.sheet === 'addRecord' ? 'bg-slate-200 text-slate-600' : 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700'"
        :disabled="!canOp"
        @click="real.sheet === 'addRecord' ? (real.sheet = null) : openForm()"
      >
        <component :is="real.sheet === 'addRecord' ? X : Plus" class="h-3 w-3" />
        {{ real.sheet === 'addRecord' ? '收起' : '记一笔' }}
      </button>
    </div>

    <!-- 今日汇总 -->
    <div class="grid grid-cols-4 gap-1.5">
      <div class="rounded-xl border border-slate-100 bg-white px-2 py-1.5 text-center shadow-sm">
        <div class="text-[8.5px] text-slate-400">今日奶量</div>
        <div class="mt-0.5 text-[12px] font-bold text-slate-800 tnum">{{ Math.round(real.today?.feeding_ml || 0) }}<span class="ml-0.5 text-[8px] font-normal text-slate-400">ml</span></div>
      </div>
      <div class="rounded-xl border border-slate-100 bg-white px-2 py-1.5 text-center shadow-sm">
        <div class="text-[8.5px] text-slate-400">睡眠</div>
        <div class="mt-0.5 text-[12px] font-bold text-slate-800 tnum">{{ Number(real.today?.sleep_hours || 0).toFixed(1) }}<span class="ml-0.5 text-[8px] font-normal text-slate-400">h</span></div>
      </div>
      <div class="rounded-xl border border-slate-100 bg-white px-2 py-1.5 text-center shadow-sm">
        <div class="text-[8.5px] text-slate-400">最高体温</div>
        <div class="mt-0.5 text-[12px] font-bold tnum" :class="Number(real.today?.temp_max || 0) >= 37.5 ? 'text-rose-600' : 'text-slate-800'">
          {{ real.today?.temp_max ? Number(real.today.temp_max).toFixed(1) : '—' }}<span class="ml-0.5 text-[8px] font-normal text-slate-400">℃</span>
        </div>
      </div>
      <div class="rounded-xl border border-slate-100 bg-white px-2 py-1.5 text-center shadow-sm">
        <div class="text-[8.5px] text-slate-400">今日记录</div>
        <div class="mt-0.5 text-[12px] font-bold text-slate-800 tnum">{{ real.today?.records || 0 }}<span class="ml-0.5 text-[8px] font-normal text-slate-400">条</span></div>
      </div>
    </div>

    <!-- 新增记录表单 -->
    <div v-if="real.sheet === 'addRecord'" class="rounded-2xl border border-blue-200 bg-blue-50/40 p-2.5 shadow-sm">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-semibold text-slate-800">手动记一笔 · 直接写入 PostgreSQL</span>
        <button class="grid h-5 w-5 place-items-center rounded-md text-slate-400 hover:bg-white" @click="real.sheet = null"><X class="h-3 w-3" /></button>
      </div>
      <div class="mt-2 flex gap-1 overflow-x-auto pb-0.5">
        <button
          v-for="t in TYPE_OPTIONS"
          :key="t.key"
          class="shrink-0 rounded-lg border px-2 py-1 text-[10px] font-medium transition"
          :class="form.type === t.key ? 'border-blue-500 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-500'"
          @click="form.type = t.key"
        >{{ t.label }}</button>
      </div>

      <div class="mt-2 grid grid-cols-2 gap-2">
        <template v-if="form.type === 'feeding'">
          <label class="block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">奶量（ml）</span>
            <input v-model="form.amount_ml" type="number" inputmode="decimal" placeholder="150" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
          <label class="block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">食物 / 备注</span>
            <input v-model="form.food_desc" maxlength="80" placeholder="配方奶 / 米粉" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
        </template>
        <template v-else-if="form.type === 'sleep'">
          <label class="block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">时长（分钟）</span>
            <input v-model="form.duration_min" type="number" placeholder="90" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
          <label class="block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">夜醒次数</span>
            <input v-model="form.wake_count" type="number" placeholder="0" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
        </template>
        <template v-else-if="form.type === 'temperature'">
          <label class="col-span-2 block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">体温（℃）</span>
            <input v-model="form.temperature_c" type="number" step="0.1" placeholder="38.9" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
        </template>
        <template v-else-if="form.type === 'growth'">
          <label class="block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">身高（cm）</span>
            <input v-model="form.height_cm" type="number" step="0.1" placeholder="67.5" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
          <label class="block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">体重（kg）</span>
            <input v-model="form.weight_kg" type="number" step="0.01" placeholder="7.8" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
          <label class="col-span-2 block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">头围（cm，可选）</span>
            <input v-model="form.head_cm" type="number" step="0.1" placeholder="42.5" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
        </template>
        <template v-else-if="form.type === 'diaper'">
          <label class="col-span-2 block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">描述</span>
            <input v-model="form.stool_type" maxlength="40" placeholder="黄色糊状 / 湿尿布" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
        </template>
        <template v-else>
          <label class="col-span-2 block">
            <span class="mb-0.5 block text-[9.5px] text-slate-500">备注</span>
            <input v-model="form.note" maxlength="120" placeholder="补充说明" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[11px] outline-none focus:border-blue-400" />
          </label>
        </template>
        <label class="col-span-2 block">
          <span class="mb-0.5 block text-[9.5px] text-slate-500">发生时间（留空 = 现在）</span>
          <input v-model="form.occurred_at" type="datetime-local" class="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] outline-none focus:border-blue-400" />
        </label>
      </div>
      <p v-if="form.err" class="mt-1.5 rounded-lg bg-rose-50 px-2 py-1 text-[10px] text-rose-600">{{ form.err }}</p>
      <button
        class="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 text-[11px] font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:bg-slate-300"
        :disabled="submitting.on || !canOp"
        @click="submit()"
      >
        <LoaderCircle v-if="submitting.on" class="h-3.5 w-3.5 animate-spin" />
        保存记录
      </button>
    </div>

    <!-- 类型筛选 -->
    <div class="flex gap-1 overflow-x-auto pb-0.5">
      <button
        v-for="f in filterList"
        :key="f.key"
        class="shrink-0 rounded-full border px-2 py-1 text-[9.5px] font-medium transition"
        :class="real.filter === f.key ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-500'"
        @click="real.filter = f.key"
      >{{ f.label }} <span class="opacity-70">{{ f.n }}</span></button>
    </div>

    <!-- 按天分组列表 -->
    <template v-if="groups.length">
      <div v-for="g in groups" :key="g.day" class="space-y-1.5">
        <div class="flex items-center gap-1.5 pt-0.5">
          <CalendarDays class="h-3 w-3 text-slate-400" />
          <span class="text-[10px] font-semibold text-slate-500">{{ g.label }}</span>
          <span class="text-[9px] text-slate-400">· {{ g.items.length }} 条</span>
        </div>
        <div
          v-for="r in g.items"
          :key="r.id"
          class="group flex items-center gap-2 rounded-2xl border border-slate-100 bg-white px-2.5 py-2 shadow-sm"
        >
          <span class="grid h-7 w-7 shrink-0 place-items-center rounded-xl" :class="CLS[r.record_type] || CLS.other">
            <component :is="ICONS[r.record_type] || ClipboardList" class="h-3.5 w-3.5" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="truncate text-[11px] font-medium text-slate-800">{{ recTitle(r) }}</div>
            <div class="mt-0.5 flex items-center gap-1.5 text-[9px] text-slate-400">
              <span>{{ RECORD_TYPES[r.record_type]?.label || r.record_type }}</span>
              <span class="mono">{{ r.time }}</span>
              <span v-if="recSub(r)" class="font-medium text-rose-500">{{ recSub(r) }}</span>
            </div>
          </div>
          <button
            class="grid h-6 w-6 shrink-0 place-items-center rounded-lg text-slate-300 transition hover:bg-rose-50 hover:text-rose-500 disabled:opacity-30"
            :disabled="!canOp"
            title="删除记录"
            @click="deleteRecord(r, recLabel(r))"
          >
            <Trash2 class="h-3 w-3" />
          </button>
        </div>
      </div>
    </template>
    <div v-else class="rounded-2xl border border-dashed border-slate-200 px-3 py-5 text-center text-[10.5px] text-slate-400">
      该类型下近 7 天没有记录
    </div>
  </div>
</template>
