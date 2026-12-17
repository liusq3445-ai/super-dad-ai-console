<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { store, toast } from '../../lib/store'
import { api } from '../../lib/api'
import { can, roleMeta } from '../../lib/roles'
import { fmtInt } from '../../lib/format'
import UiBadge from '../ui/UiBadge.vue'
import {
  Database, HardDrive, BookOpen, Layers, RefreshCw, ShieldCheck, Server, Cpu, Zap, Clock,
  LoaderCircle, Lock, Wrench, CircleAlert, ArrowRight, FileText, CheckCircle2, LibraryBig,
} from 'lucide-vue-next'

const data = ref(null)
const loading = ref(false)
const reindexing = ref(false)
const err = ref('')

const canReindex = computed(() => can(store.role, 'kb.reindex'))
const roleName = computed(() => roleMeta(store.role).label)

async function load() {
  if (loading.value) return
  loading.value = true
  err.value = ''
  try {
    data.value = await api('/api/db')
  } catch (e) {
    err.value = e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(
  () => store.activity?.ts,
  () => load(),
)

const sys = computed(() => data.value?.system || store.system || {})
const tables = computed(() => (data.value?.tables || []).slice().sort((a, b) => (a.overlay === b.overlay ? b.rows - a.rows : a.overlay ? 1 : -1)))
const maxRows = computed(() => Math.max(1, ...tables.value.map((t) => t.rows)))
const kbDocs = computed(() => data.value?.kbDocs || [])
const dbSizeText = computed(() => {
  const b = data.value?.dbSizeBytes || 0
  if (!b) return '—'
  if (b >= 1024 * 1024 * 1024) return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`
  return `${(b / 1024 / 1024).toFixed(2)} MB`
})
const totalRows = computed(() => tables.value.reduce((s, t) => s + t.rows, 0))

const tiles = computed(() => [
  {
    label: 'PostgreSQL 数据库', value: dbSizeText.value, unit: '',
    sub: `${data.value?.dbHost || sys.value.db?.host || '—'} / ${data.value?.dbName || 'superdad'}`,
    icon: Database, bg: 'bg-blue-50', fg: 'text-blue-600',
  },
  {
    label: '业务表总行数', value: fmtInt(totalRows.value), unit: '行',
    sub: `${tables.value.filter((t) => !t.overlay).length} 张业务表 + 2 张控制台覆盖表`,
    icon: Layers, bg: 'bg-slate-100', fg: 'text-slate-600',
  },
  {
    label: '育儿知识库文档', value: kbDocs.value.length, unit: '篇',
    sub: `${sys.value.rag?.collection || 'superdad_kb'} · Milvus 向量索引`,
    icon: BookOpen, bg: 'bg-teal-50', fg: 'text-teal-600',
  },
  {
    label: 'Checkpoint 线程', value: store.agent?.checkpointThreads ?? 0, unit: '个',
    sub: 'LangGraph 持久化会话记忆',
    icon: ShieldCheck, bg: 'bg-violet-50', fg: 'text-violet-600',
  },
])

const sysRows = computed(() => [
  { label: 'FastAPI 后端', ok: !!sys.value.api?.ok, value: sys.value.api?.ok ? sys.value.realApi || sys.value.api?.url : sys.value.api?.error || '离线' },
  { label: 'PostgreSQL', ok: !!sys.value.db?.ok, value: `${sys.value.db?.host}:${sys.value.db?.port} / ${sys.value.db?.database}` },
  { label: 'LLM 大模型', ok: !!sys.value.llm?.ok, value: `${sys.value.llm?.provider} · ${sys.value.llm?.model}` },
  { label: '意图分类模型', ok: !!sys.value.intent?.ok, value: sys.value.intent?.ok ? `BERT ONNX · 阈值 ${sys.value.intent?.threshold}` : '降级' },
  { label: '向量库', ok: !!sys.value.rag?.ok, value: `${sys.value.rag?.collection} · ${sys.value.rag?.embed_model} (${sys.value.rag?.embed_dim || '—'}d)` },
  { label: '日报调度器', ok: !!sys.value.scheduler?.enabled, value: sys.value.scheduler?.next_run ? `下次 ${sys.value.scheduler.next_run} · cron ${sys.value.scheduler?.cron}` : '未启用' },
])

async function reindex() {
  if (!canReindex.value) {
    toast(`当前角色「${roleName.value}」没有「重建知识库索引」权限`, 'error', 3200)
    return
  }
  if (reindexing.value) return
  reindexing.value = true
  try {
    const res = await api('/api/kb/reindex', { method: 'POST', body: {} })
    toast(`知识库索引已重建：${JSON.stringify(res.result || {}).slice(0, 60)}`, 'success', 3600)
    await load()
  } catch (e) {
    toast(e.message || '索引重建失败', 'error', 4600)
  } finally {
    reindexing.value = false
  }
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

    <div v-if="err" class="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">
      <span class="flex items-center gap-1.5"><CircleAlert class="h-3.5 w-3.5" />{{ err }}</span>
      <button class="rounded-lg bg-white px-2 py-1 text-[10.5px] font-medium text-rose-600 shadow-sm" @click="load()">重试</button>
    </div>

    <div class="grid grid-cols-1 gap-3.5 xl:grid-cols-3">
      <!-- 数据表 -->
      <section class="card overflow-hidden xl:col-span-2">
        <div class="card-head">
          <div>
            <div class="card-title flex items-center gap-1.5"><Database class="h-3.5 w-3.5 text-blue-600" />PostgreSQL 数据表实时行数</div>
            <div class="card-sub mt-0.5">监控台直接查询 {{ data?.dbHost || '192.168.150.101:5432' }} / {{ data?.dbName || 'superdad' }}，非缓存快照</div>
          </div>
          <button
            class="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
            @click="load()"
          >
            <RefreshCw class="h-3 w-3" :class="loading ? 'animate-spin' : ''" />刷新
          </button>
        </div>
        <div class="grid grid-cols-1 divide-y divide-slate-50 sm:grid-cols-2 sm:divide-y-0">
          <div
            v-for="(t, i) in tables"
            :key="t.name"
            class="flex items-center gap-2.5 px-4 py-2.5"
            :class="i >= 1 ? 'sm:border-t sm:border-slate-50' : ''"
          >
            <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg" :class="t.overlay ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-600'">
              <component :is="t.overlay ? ShieldCheck : FileText" class="h-3.5 w-3.5" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="truncate text-[11.5px] font-medium text-slate-800">{{ t.label }}</span>
                <span class="mono truncate text-[9px] text-slate-400">{{ t.name }}</span>
                <UiBadge v-if="t.overlay" tone="amber" size="sm">控制台</UiBadge>
              </div>
              <div class="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  class="h-full rounded-full"
                  :class="t.overlay ? 'bg-amber-400' : 'bg-gradient-to-r from-blue-500 to-sky-400'"
                  :style="{ width: Math.max(2, Math.round((t.rows / maxRows) * 100)) + '%' }"
                ></div>
              </div>
            </div>
            <span class="mono shrink-0 text-[12px] font-bold text-slate-800 tnum">{{ fmtInt(t.rows) }}</span>
          </div>
        </div>
      </section>

      <!-- 服务连接信息 -->
      <section class="card overflow-hidden">
        <div class="card-head">
          <div>
            <div class="card-title flex items-center gap-1.5"><Server class="h-3.5 w-3.5 text-violet-600" />真实服务接入信息</div>
            <div class="card-sub mt-0.5">来自 /api/health 与监控台配置</div>
          </div>
        </div>
        <div class="divide-y divide-slate-50">
          <div v-for="r in sysRows" :key="r.label" class="flex items-center gap-2 px-3.5 py-2">
            <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="r.ok ? 'bg-emerald-500' : 'bg-rose-500'"></span>
            <span class="w-[92px] shrink-0 text-[10.5px] text-slate-500">{{ r.label }}</span>
            <span class="mono min-w-0 flex-1 truncate text-right text-[10px] font-medium" :class="r.ok ? 'text-slate-700' : 'text-rose-500'" :title="r.value">{{ r.value }}</span>
          </div>
        </div>
        <!-- 重建索引 -->
        <div class="border-t border-slate-100 px-3.5 py-3">
          <button
            class="flex h-8 w-full items-center justify-center gap-1.5 rounded-xl text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
            :class="canReindex ? 'bg-slate-900 text-white hover:bg-slate-700' : 'bg-slate-100 text-slate-400'"
            :disabled="!canReindex || reindexing"
            :title="canReindex ? '调用真实后端 POST /api/admin/reindex 重建 kb_docs + Milvus 索引' : `当前角色「${roleName}」没有「重建知识库索引」权限`"
            @click="reindex()"
          >
            <LoaderCircle v-if="reindexing" class="h-3.5 w-3.5 animate-spin" />
            <Wrench v-else-if="canReindex" class="h-3.5 w-3.5" />
            <Lock v-else class="h-3.5 w-3.5" />
            {{ reindexing ? '正在重建 kb_docs → Milvus 索引…' : '重建知识库索引' }}
          </button>
          <p class="mt-1.5 text-[9.5px] leading-relaxed text-slate-400">
            调用真实后端 <span class="mono text-slate-500">POST /api/admin/reindex</span>，将 kb_docs 重新向量化写入 Milvus；无权限角色按钮禁用，服务端仍会二次校验（RBAC）。
          </p>
        </div>
      </section>
    </div>

    <!-- 知识库文档 -->
    <section class="card overflow-hidden">
      <div class="card-head">
        <div>
          <div class="card-title flex items-center gap-1.5"><LibraryBig class="h-3.5 w-3.5 text-teal-600" />RAG 知识库文档（kb_docs）</div>
          <div class="card-sub mt-0.5">Milvus 混合检索（dense + BM25 RRF）· age_min_month / age_max_month 为硬过滤条件</div>
        </div>
        <span class="hidden items-center gap-1 text-[10.5px] text-slate-400 sm:flex">
          <CheckCircle2 class="h-3 w-3 text-emerald-500" />{{ kbDocs.length }} 篇已入库
        </span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr class="border-b border-slate-100 bg-slate-50/60 text-[10px] font-medium text-slate-400">
              <th class="px-4 py-2">#</th>
              <th class="px-3 py-2">标题</th>
              <th class="px-3 py-2">知识路径</th>
              <th class="px-3 py-2">主题</th>
              <th class="px-3 py-2">适用月龄</th>
              <th class="px-4 py-2 text-right">字数</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-50">
            <tr v-for="d in kbDocs" :key="d.id" class="text-[11px] transition hover:bg-slate-50/60">
              <td class="mono px-4 py-2 text-[10px] text-slate-400">{{ d.id }}</td>
              <td class="max-w-[260px] px-3 py-2"><div class="truncate font-medium text-slate-800" :title="d.title">{{ d.title }}</div></td>
              <td class="px-3 py-2 text-slate-500">{{ d.section_path }}</td>
              <td class="px-3 py-2"><UiBadge tone="teal" size="sm">{{ d.topic }}</UiBadge></td>
              <td class="mono px-3 py-2 text-[10px] text-slate-500">{{ d.age_min_month }}–{{ d.age_max_month }} 月</td>
              <td class="mono px-4 py-2 text-right text-[10px] text-slate-500">{{ d.chars }} 字</td>
            </tr>
            <tr v-if="!kbDocs.length">
              <td colspan="6" class="px-4 py-8 text-center text-[11px] text-slate-400">{{ loading ? '加载中…' : '暂无知识库文档' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
