<script setup>
import { ref, computed } from 'vue'
import { real, generateReport } from '../../lib/realStore'
import { store } from '../../lib/store'
import { can } from '../../lib/roles'
import {
  FileText, FileBarChart, Sparkles, LoaderCircle, TriangleAlert, ChevronDown, ChevronUp, RefreshCw, Clock,
} from 'lucide-vue-next'

const canOp = computed(() => can(store.role, 'phone.operate'))
const expanded = ref({})
function toggle(id) {
  expanded.value = { ...expanded.value, [id]: !expanded.value[id] }
}
function metricsText(m) {
  if (!m) return []
  return [
    { label: '总奶量', value: `${Math.round(m.feeding_ml || 0)}`, unit: 'ml', sub: `日均 ${Math.round(m.feeding_ml_avg || 0)}ml · 喂养 ${m.feeding_count || 0} 次` },
    { label: '睡眠时长', value: `${Number(m.sleep_hours_total || 0).toFixed(1)}`, unit: 'h', sub: `日均 ${(m.sleep_hours_avg || 0).toFixed ? Number(m.sleep_hours_avg || 0).toFixed(1) : m.sleep_hours_avg}h · 夜醒 ${m.wake_count || 0} 次` },
    { label: '最高体温', value: m.temp_max ? Number(m.temp_max).toFixed(1) : '—', unit: '℃', sub: `偏高记录 ${m.temp_high || 0} 次` },
    { label: '记录条数', value: `${m.total_records || 0}`, unit: '条', sub: `统计 ${m.days || 0} 天` },
  ]
}
</script>

<template>
  <div class="space-y-2.5">
    <div>
      <div class="text-[12px] font-semibold text-slate-800">照护报告</div>
      <div class="mt-0.5 text-[9.5px] text-slate-400">来自 daily_reports 表 · 数值由 SQL 聚合，叙述由真实 LLM 生成</div>
    </div>

    <!-- 生成操作 -->
    <div class="rounded-2xl border border-slate-100 bg-white p-2.5 shadow-sm">
      <div class="grid grid-cols-2 gap-1.5">
        <button
          class="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-blue-600 text-[11px] font-medium text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          :disabled="!canOp || !!real.loading.reportGen"
          @click="generateReport('daily')"
        >
          <LoaderCircle v-if="real.loading.reportGen === 'daily'" class="h-3.5 w-3.5 animate-spin" />
          <FileText v-else class="h-3.5 w-3.5" />
          {{ real.loading.reportGen === 'daily' ? '生成中…' : '生成今日日报' }}
        </button>
        <button
          class="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 text-[11px] font-medium text-violet-700 transition hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="!canOp || !!real.loading.reportGen"
          @click="generateReport('weekly')"
        >
          <LoaderCircle v-if="real.loading.reportGen === 'weekly'" class="h-3.5 w-3.5 animate-spin" />
          <FileBarChart v-else class="h-3.5 w-3.5" />
          {{ real.loading.reportGen === 'weekly' ? '生成中…' : '生成本周周报' }}
        </button>
      </div>
      <p class="mt-1.5 flex items-center gap-1 text-[9px] leading-snug text-slate-400">
        <Sparkles class="h-2.5 w-2.5 shrink-0 text-violet-400" />
        真实后端会读取 care_records 聚合指标，再用 LLM 写 2 段观察与建议，结果幂等写入 daily_reports
      </p>
    </div>

    <!-- 报告列表 -->
    <template v-if="real.reports.length">
      <div v-for="r in real.reports" :key="r.id" class="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <span
              class="rounded-md px-1.5 py-[1px] text-[9px] font-semibold"
              :class="r.report_type === 'weekly' ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700'"
            >{{ r.report_type === 'weekly' ? '周报' : '日报' }}</span>
            <span class="text-[10.5px] font-semibold text-slate-800">#{{ r.id }}</span>
            <span class="truncate text-[9px] text-slate-400">{{ r.period }}</span>
          </div>
          <span class="flex shrink-0 items-center gap-0.5 text-[8.5px] text-slate-400">
            <Clock class="h-2.5 w-2.5" />{{ String(r.created_at || '').slice(5, 16) }}
          </span>
        </div>

        <!-- 指标 -->
        <div v-if="r.metrics && Object.keys(r.metrics).length" class="mt-2 grid grid-cols-2 gap-1.5">
          <div v-for="m in metricsText(r.metrics)" :key="m.label" class="rounded-xl bg-slate-50 px-2 py-1.5">
            <div class="text-[8.5px] text-slate-400">{{ m.label }}</div>
            <div class="mt-0.5 flex items-baseline gap-0.5">
              <span class="text-[13px] font-bold leading-none text-slate-800 tnum">{{ m.value }}</span>
              <span class="text-[8.5px] text-slate-400">{{ m.unit }}</span>
            </div>
            <div class="mt-0.5 truncate text-[8px] text-slate-400">{{ m.sub }}</div>
          </div>
        </div>

        <!-- 规则 flag -->
        <div v-if="r.flags && r.flags.length" class="mt-2 space-y-0.5 rounded-xl border border-amber-100 bg-amber-50/70 px-2 py-1.5">
          <div v-for="(f, i) in r.flags" :key="i" class="flex items-start gap-1 text-[9.5px] leading-snug text-amber-800">
            <TriangleAlert class="mt-[1px] h-2.5 w-2.5 shrink-0" />
            <span>{{ f }}</span>
          </div>
        </div>

        <!-- 报告正文 -->
        <div class="mt-2">
          <p
            class="whitespace-pre-wrap text-[10.5px] leading-relaxed text-slate-600"
            :class="expanded[r.id] ? '' : 'line-clamp-4'"
          >{{ r.content }}</p>
          <button class="mt-1 flex items-center gap-0.5 text-[9.5px] font-medium text-blue-600" @click="toggle(r.id)">
            {{ expanded[r.id] ? '收起' : '展开全文' }}
            <component :is="expanded[r.id] ? ChevronUp : ChevronDown" class="h-3 w-3" />
          </button>
        </div>
      </div>
    </template>
    <div v-else-if="real.loading.reports" class="flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-200 py-6 text-[10.5px] text-slate-400">
      <LoaderCircle class="h-3.5 w-3.5 animate-spin" />正在读取报告…
    </div>
    <div v-else class="rounded-2xl border border-dashed border-slate-200 px-3 py-6 text-center">
      <FileText class="mx-auto h-5 w-5 text-slate-300" />
      <p class="mt-1.5 text-[10.5px] text-slate-400">还没有报告，点击上方按钮让真实后端生成一份</p>
    </div>
  </div>
</template>
