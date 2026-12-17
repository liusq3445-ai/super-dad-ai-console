<script setup>
import { computed } from 'vue'
import { real, sendChat } from '../../lib/realStore'
import { store, toast } from '../../lib/store'
import { can } from '../../lib/roles'
import {
  Syringe, ShieldCheck, CircleAlert, CircleCheck, MessageCircle, ChevronRight, Info,
} from 'lucide-vue-next'

const canOp = computed(() => can(store.role, 'phone.operate'))
const items = computed(() => real.vaccines.items || [])
const pending = computed(() => items.value.filter((v) => v.status === 'pending').slice().sort((a, b) => a.days - b.days))
const done = computed(() => items.value.filter((v) => v.status === 'done'))
const overdue = computed(() => pending.value.filter((v) => v.overdue).length)
const soon = computed(() => pending.value.filter((v) => !v.overdue && v.days <= 14).length)
const donePreview = computed(() => done.value.slice(0, 6))

function register(v) {
  if (!canOp.value) {
    toast('当前角色没有「操作家长端」权限', 'error', 3000)
    return
  }
  if (real.chat.sending) {
    toast('上一轮 AI 对话仍在进行中', 'info', 2200)
    return
  }
  real.tab = 'chat'
  sendChat(`${v.name}第${v.dose}剂已经打了`)
}
</script>

<template>
  <div class="space-y-2.5">
    <div>
      <div class="text-[12px] font-semibold text-slate-800">疫苗计划</div>
      <div class="mt-0.5 text-[9.5px] text-slate-400">来自 vaccine_plan 表 · 接种登记需在对话中二次确认</div>
    </div>

    <!-- 统计 -->
    <div class="grid grid-cols-3 gap-1.5">
      <div class="rounded-2xl border border-slate-100 bg-white px-2 py-2 text-center shadow-sm">
        <div class="mx-auto grid h-6 w-6 place-items-center rounded-lg bg-amber-50 text-amber-600"><Syringe class="h-3 w-3" /></div>
        <div class="mt-1 text-[16px] font-bold leading-none text-slate-900 tnum">{{ pending.length }}</div>
        <div class="mt-0.5 text-[8.5px] text-slate-400">待接种</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white px-2 py-2 text-center shadow-sm">
        <div class="mx-auto grid h-6 w-6 place-items-center rounded-lg" :class="overdue ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-400'"><CircleAlert class="h-3 w-3" /></div>
        <div class="mt-1 text-[16px] font-bold leading-none tnum" :class="overdue ? 'text-rose-600' : 'text-slate-900'">{{ overdue }}</div>
        <div class="mt-0.5 text-[8.5px] text-slate-400">已逾期</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white px-2 py-2 text-center shadow-sm">
        <div class="mx-auto grid h-6 w-6 place-items-center rounded-lg bg-emerald-50 text-emerald-600"><CircleCheck class="h-3 w-3" /></div>
        <div class="mt-1 text-[16px] font-bold leading-none text-slate-900 tnum">{{ done.length }}</div>
        <div class="mt-0.5 text-[8.5px] text-slate-400">已接种</div>
      </div>
    </div>

    <!-- 提示 -->
    <div class="flex items-start gap-1.5 rounded-xl bg-blue-50 px-2.5 py-2 text-[9.5px] leading-snug text-blue-800">
      <Info class="mt-[1px] h-3 w-3 shrink-0" />
      <span>点击「去登记」会向 AI 发起真实请求：<b>先挂起在 checkpoint</b>，在对话里点「确认执行」后才更新 vaccine_plan。</span>
    </div>

    <!-- 待接种 -->
    <div class="space-y-1.5">
      <div class="flex items-center gap-1.5">
        <span class="text-[10px] font-semibold text-slate-500">待接种</span>
        <span class="rounded-full bg-slate-100 px-1.5 text-[9px] text-slate-500">{{ pending.length }}</span>
        <span v-if="soon" class="ml-auto text-[9px] text-amber-600">14 天内应种 {{ soon }} 剂</span>
      </div>
      <div
        v-for="v in pending"
        :key="`${v.code}-${v.dose}`"
        class="flex items-center gap-2 rounded-2xl border bg-white px-2.5 py-2 shadow-sm"
        :class="v.overdue ? 'border-rose-100' : 'border-slate-100'"
      >
        <span class="grid h-7 w-7 shrink-0 place-items-center rounded-xl" :class="v.overdue ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'">
          <Syringe class="h-3.5 w-3.5" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1">
            <span class="truncate text-[11px] font-semibold text-slate-800">{{ v.name }}</span>
            <span class="shrink-0 rounded bg-slate-100 px-1 py-[1px] text-[8.5px] text-slate-500">第 {{ v.dose }} 剂</span>
          </div>
          <div class="mt-0.5 flex items-center gap-1.5 text-[9px]">
            <span class="text-slate-400">应种 {{ v.due_date }}</span>
            <span v-if="v.overdue" class="rounded bg-rose-50 px-1 py-[1px] font-medium text-rose-600">已逾期 {{ Math.abs(v.days) }} 天</span>
            <span v-else-if="v.days <= 14" class="rounded bg-amber-50 px-1 py-[1px] font-medium text-amber-700">{{ v.days }} 天后</span>
            <span v-else class="text-slate-400">{{ v.days }} 天后</span>
          </div>
        </div>
        <button
          class="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 text-[9.5px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40"
          :class="v.overdue ? 'bg-rose-600 text-white hover:bg-rose-700' : 'bg-slate-900 text-white hover:bg-slate-700'"
          :disabled="!canOp"
          @click="register(v)"
        >
          <MessageCircle class="h-2.5 w-2.5" />去登记
        </button>
      </div>
      <div v-if="!pending.length" class="rounded-2xl border border-dashed border-slate-200 py-4 text-center text-[10.5px] text-slate-400">
        当前没有待接种的疫苗
      </div>
    </div>

    <!-- 已接种 -->
    <div v-if="donePreview.length" class="space-y-1.5 pt-0.5">
      <div class="flex items-center gap-1.5">
        <span class="text-[10px] font-semibold text-slate-500">已接种</span>
        <span class="rounded-full bg-emerald-50 px-1.5 text-[9px] text-emerald-600">{{ done.length }} 剂</span>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white px-2.5 py-2 shadow-sm">
        <div v-for="v in donePreview" :key="`d-${v.code}-${v.dose}`" class="flex items-center gap-1.5 py-1">
          <ShieldCheck class="h-3 w-3 shrink-0 text-emerald-500" />
          <span class="min-w-0 flex-1 truncate text-[10px] text-slate-600">{{ v.name }} 第 {{ v.dose }} 剂</span>
          <span class="mono shrink-0 text-[8.5px] text-slate-400">{{ v.due_date }}</span>
        </div>
        <div v-if="done.length > donePreview.length" class="pt-0.5 text-center text-[9px] text-slate-400">还有 {{ done.length - donePreview.length }} 剂已接种记录…</div>
      </div>
    </div>
  </div>
</template>
