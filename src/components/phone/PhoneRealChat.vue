<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import {
  real,
  sendChat,
  confirmGate,
  clearChat,
  INTENT_LABELS,
  SOURCE_LABELS,
  TOOL_LABELS,
} from '../../lib/realStore'
import { store } from '../../lib/store'
import { can } from '../../lib/roles'
import {
  Send, Bot, Sparkles, LoaderCircle, AlertTriangle, Check, X, Trash2, ShieldCheck, ChevronRight, CircleAlert,
} from 'lucide-vue-next'

const listEl = ref(null)
const canOp = computed(() => can(store.role, 'phone.operate'))
const awaiting = computed(() => real.state.waiting)
const suggestions = [
  '今天上午十点喂了 150ml 奶',
  '刚量了身高 67.5 厘米，体重 7.8 公斤，发育怎么样',
  '六个月宝宝能吃什么辅食',
  '下周要打什么疫苗',
]

function scrollBottom() {
  nextTick(() => {
    const el = listEl.value
    if (el) el.scrollTop = el.scrollHeight
  })
}
watch(
  () => [
    real.messages.length,
    real.chat.sending,
    real.messages[real.messages.length - 1]?.content,
    real.messages[real.messages.length - 1]?.liveTrace?.length,
    real.state.waiting,
  ],
  scrollBottom,
)
watch(() => real.tab, (t) => {
  if (t === 'chat') scrollBottom()
})

function onSend(text) {
  if (real.chat.sending) return
  sendChat(text)
}
function onKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    onSend(real.chat.input)
  }
}
function metaChips(m) {
  const meta = m.meta || {}
  const out = []
  if (meta.intent) out.push({ label: INTENT_LABELS[meta.intent] || meta.intent, cls: 'bg-blue-50 text-blue-700 border-blue-100' })
  if (meta.intent_source) out.push({ label: SOURCE_LABELS[meta.intent_source] || meta.intent_source, cls: 'bg-slate-100 text-slate-500 border-slate-200' })
  if (meta.domain && meta.domain !== 'none') out.push({ label: `域 · ${meta.domain}`, cls: 'bg-violet-50 text-violet-700 border-violet-100' })
  const tools = []
  for (const t of meta.trace || []) {
    if (t?.node === 'execute' && Array.isArray(t.steps)) {
      for (const s of t.steps) if (s?.tool && !tools.includes(s.tool)) tools.push(s.tool)
    }
  }
  for (const tool of tools.slice(0, 2)) out.push({ label: TOOL_LABELS[tool] || tool, cls: 'bg-emerald-50 text-emerald-700 border-emerald-100' })
  if (tools.length > 2) out.push({ label: `+${tools.length - 2} 工具`, cls: 'bg-emerald-50 text-emerald-700 border-emerald-100' })
  if (meta.awaiting_confirm) out.push({ label: '确认门 · 待确认', cls: 'bg-amber-50 text-amber-700 border-amber-200' })
  else if (meta.followup) out.push({ label: '追问', cls: 'bg-amber-50 text-amber-700 border-amber-100' })
  return out
}
function dotCls(tone) {
  return {
    blue: 'bg-blue-500',
    violet: 'bg-violet-500',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    slate: 'bg-slate-400',
  }[tone] || 'bg-slate-400'
}
function msgTime(m) {
  const s = String(m.at || '')
  if (s.includes('T')) {
    const d = new Date(s)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  return s.slice(11, 16)
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <!-- 会话工具条 -->
    <div class="flex shrink-0 items-center justify-between pb-1.5">
      <div class="flex items-center gap-1.5">
        <span class="relative grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-violet-600 to-blue-500 text-white">
          <Bot class="h-3.5 w-3.5" />
          <span class="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white bg-emerald-500"></span>
        </span>
        <div class="leading-tight">
          <div class="text-[11px] font-semibold text-slate-800">超级奶爸AI 育儿助手</div>
          <div class="text-[9px] text-slate-400">Planner → Executor → Reflector · checkpoint 持久化</div>
        </div>
      </div>
      <button
        class="grid h-6 w-6 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-rose-500 disabled:opacity-30"
        :disabled="!canOp || real.chat.sending || !real.messages.length"
        title="清空当前宝宝对话与记忆"
        @click="clearChat()"
      >
        <Trash2 class="h-3.5 w-3.5" />
      </button>
    </div>

    <!-- 消息列表 -->
    <div ref="listEl" class="min-h-0 flex-1 space-y-2.5 overflow-y-auto pb-2 pr-0.5">
      <!-- 空状态 -->
      <div v-if="!real.messages.length && !real.chat.sending" class="flex h-full flex-col items-center justify-center px-2 text-center">
        <span class="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-violet-600 to-blue-500 text-white shadow-lg shadow-violet-500/25">
          <Sparkles class="h-5 w-5" />
        </span>
        <div class="mt-2.5 text-[12.5px] font-semibold text-slate-800">自由问，真实答</div>
        <p class="mt-1 max-w-[220px] text-[10.5px] leading-relaxed text-slate-500">
          记录喂养/睡眠/体温、算生长百分位、查疫苗、问育儿知识、生成报告。写操作会先挂起，确认后才落库。
        </p>
        <div class="mt-3 w-full space-y-1.5">
          <button
            v-for="s in suggestions.slice(1)"
            :key="s"
            class="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left text-[10.5px] text-slate-600 shadow-sm transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
            :disabled="!canOp || real.chat.sending"
            @click="onSend(s)"
          >
            <span class="truncate">{{ s }}</span>
            <ChevronRight class="h-3 w-3 shrink-0 text-slate-300" />
          </button>
        </div>
      </div>

      <!-- 消息气泡 -->
      <template v-else>
        <div v-for="m in real.messages" :key="m.id" class="flex gap-1.5" :class="m.role === 'user' ? 'justify-end' : 'justify-start'">
          <template v-if="m.role === 'user'">
            <div class="max-w-[82%]">
              <div class="rounded-2xl rounded-br-md bg-blue-600 px-2.5 py-2 text-[11px] leading-relaxed text-white shadow-sm shadow-blue-600/20">
                <span class="whitespace-pre-wrap break-words">{{ m.content }}</span>
              </div>
              <div class="mt-0.5 text-right text-[8.5px] text-slate-400">{{ msgTime(m) }}</div>
            </div>
          </template>
          <template v-else>
            <span class="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white text-violet-600 shadow-sm ring-1 ring-slate-200">
              <Bot class="h-3.5 w-3.5" />
            </span>
            <div class="min-w-0 max-w-[84%]">
              <div
                class="rounded-2xl rounded-tl-md border px-2.5 py-2 shadow-sm"
                :class="m.error ? 'border-rose-200 bg-rose-50' : 'border-slate-100 bg-white'"
              >
                <!-- 生成中 -->
                <template v-if="m.pending">
                  <div class="flex items-center gap-1.5 text-[10.5px] text-slate-500">
                    <LoaderCircle class="h-3 w-3 animate-spin text-blue-600" />
                    <span>正在编排{{ m.liveTrace?.length ? `（${m.liveTrace.length} 个节点）` : '…' }}</span>
                  </div>
                  <div v-if="m.liveTrace?.length" class="mt-1.5 space-y-1">
                    <div v-for="(s, i) in m.liveTrace" :key="i" class="flex items-start gap-1.5 rounded-lg bg-slate-50 px-1.5 py-1">
                      <span class="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full" :class="dotCls(s.tone)"></span>
                      <div class="min-w-0">
                        <div class="text-[9.5px] font-medium leading-snug text-slate-600">{{ s.label }}</div>
                        <div v-if="s.sub" class="mt-0.5 text-[8.5px] leading-snug text-slate-400">{{ s.sub }}</div>
                      </div>
                    </div>
                  </div>
                  <div v-else class="mt-1.5 flex items-center gap-1">
                    <span class="typing-dot h-1 w-1 rounded-full bg-slate-400"></span>
                    <span class="typing-dot h-1 w-1 rounded-full bg-slate-400" style="animation-delay: 0.15s"></span>
                    <span class="typing-dot h-1 w-1 rounded-full bg-slate-400" style="animation-delay: 0.3s"></span>
                  </div>
                </template>
                <template v-else>
                  <div
                    class="whitespace-pre-wrap break-words text-[11px] leading-relaxed"
                    :class="m.error ? 'text-rose-600' : 'text-slate-700'"
                  >{{ m.content }}</div>
                </template>
              </div>

              <!-- 编排标签 -->
              <div v-if="!m.pending && (m.meta?.intent || m.awaiting)" class="mt-1 flex flex-wrap gap-1">
                <span
                  v-for="(c, i) in metaChips(m)"
                  :key="i"
                  class="rounded-md border px-1.5 py-[1px] text-[8.5px] font-medium leading-tight"
                  :class="c.cls"
                >{{ c.label }}</span>
              </div>
              <div v-if="!m.pending" class="mt-0.5 text-[8.5px] text-slate-400">{{ msgTime(m) }}</div>
            </div>
          </template>
        </div>
      </template>
    </div>

    <!-- 确认门操作条 -->
    <div
      v-if="awaiting && !real.chat.sending"
      class="mb-1.5 shrink-0 rounded-2xl border border-amber-200 bg-amber-50 p-2.5 shadow-sm"
    >
      <div class="flex items-start gap-1.5">
        <span class="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-600">
          <ShieldCheck class="h-3.5 w-3.5" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="text-[10.5px] font-semibold leading-tight text-amber-900">写操作等待确认（Human-in-the-loop）</div>
          <p class="mt-0.5 text-[9.5px] leading-snug text-amber-700">
            {{ real.state.pending?.message || '动作已通过 interrupt 挂起在 Postgres checkpoint，确认后才会写入数据库。' }}
          </p>
        </div>
      </div>
      <div class="mt-2 grid grid-cols-2 gap-1.5">
        <button
          class="flex h-8 items-center justify-center gap-1 rounded-xl bg-amber-500 text-[11px] font-semibold text-white shadow-sm transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:bg-slate-300"
          :disabled="!canOp"
          @click="confirmGate('confirm')"
        >
          <Check class="h-3.5 w-3.5" :stroke-width="2.6" />确认执行
        </button>
        <button
          class="flex h-8 items-center justify-center gap-1 rounded-xl border border-amber-300 bg-white text-[11px] font-semibold text-amber-700 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="!canOp"
          @click="confirmGate('cancel')"
        >
          <X class="h-3.5 w-3.5" :stroke-width="2.6" />取消
        </button>
      </div>
    </div>

    <!-- 快捷语 -->
    <div v-if="!real.chat.sending && real.messages.length" class="mb-1.5 flex shrink-0 gap-1.5 overflow-x-auto pb-0.5">
      <button
        v-for="s in suggestions"
        :key="s"
        class="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[9.5px] text-slate-500 shadow-sm transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
        :disabled="!canOp"
        @click="onSend(s)"
      >{{ s }}</button>
    </div>

    <!-- 输入栏 -->
    <div class="flex shrink-0 items-end gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/10">
      <textarea
        v-model="real.chat.input"
        rows="1"
        maxlength="500"
        :disabled="!canOp || real.chat.sending"
        :placeholder="!canOp ? '只读角色不可发送消息' : real.chat.sending ? 'AI 正在思考…' : '说点什么，例如「刚喂了 120ml 奶」'"
        class="max-h-[64px] min-h-[30px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[11px] leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
        @keydown="onKeydown"
      ></textarea>
      <button
        class="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/25 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        :disabled="!canOp || real.chat.sending || !real.chat.input.trim()"
        title="发送（Enter）"
        @click="onSend(real.chat.input)"
      >
        <LoaderCircle v-if="real.chat.sending" class="h-4 w-4 animate-spin" />
        <Send v-else class="h-3.5 w-3.5" />
      </button>
    </div>
  </div>
</template>
