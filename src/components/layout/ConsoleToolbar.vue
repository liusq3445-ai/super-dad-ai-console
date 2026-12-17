<script setup>
import { computed } from 'vue'
import { store, manualRefresh } from '../../lib/store'
import UiButton from '../ui/UiButton.vue'
import { RefreshCw, ChevronRight } from 'lucide-vue-next'
import { fmtHMS } from '../../lib/format'

const META = {
  overview: { title: '运营总览', sub: '真实 PostgreSQL 聚合 · 实时指标、趋势与风险' },
  alerts: { title: '告警中心', sub: '基于真实业务规则派生的风险信号与处置闭环' },
  db: { title: '数据与知识库', sub: 'PostgreSQL 数据表、kb_docs 与 Milvus 索引' },
  users: { title: '用户与宝宝', sub: '来自 babies / care_records / vaccine_plan 的真实档案' },
  tasks: { title: '任务与确认门', sub: '报告生成记录与 LangGraph 人工确认挂起任务' },
  agent: { title: 'Agent 编排洞察', sub: '真实意图分布、工具调用与调用链路轨迹' },
  logs: { title: '日志事件流', sub: '真实业务事件流 · SSE 实时推送' },
  access: { title: '权限与审计', sub: '角色权限矩阵、视角切换与操作审计' },
}
const meta = computed(() => META[store.view] || META.overview)
</script>

<template>
  <div class="flex h-[48px] shrink-0 items-center justify-between gap-3 border-b border-slate-200/70 bg-[#f4f6f9]/90 px-4 backdrop-blur">
    <div class="flex items-center gap-2 min-w-0">
      <span class="hidden text-[11px] text-slate-400 md:inline">控制台</span>
      <ChevronRight class="hidden h-3 w-3 text-slate-300 md:block" />
      <h1 class="text-[15px] font-semibold tracking-tight text-slate-900 whitespace-nowrap">{{ meta.title }}</h1>
      <span class="hidden truncate text-[11.5px] text-slate-400 lg:block">· {{ meta.sub }}</span>
    </div>
    <div class="flex items-center gap-2.5 shrink-0">
      <span class="hidden text-[11px] text-slate-400 sm:block">
        更新于 <span class="mono text-slate-500">{{ store.lastUpdated ? fmtHMS(store.lastUpdated) : '--:--:--' }}</span>
      </span>
      <UiButton variant="outline" size="sm" :loading="store.refreshing" @click="manualRefresh">
        <RefreshCw v-if="!store.refreshing" class="h-3.5 w-3.5" />
        <span class="hidden sm:inline">刷新</span>
      </UiButton>
    </div>
  </div>
</template>
