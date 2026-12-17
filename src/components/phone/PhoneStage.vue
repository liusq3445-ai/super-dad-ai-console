<script setup>
import { computed, reactive, watch } from 'vue'
import { store } from '../../lib/store'
import { can } from '../../lib/roles'
import {
  real,
  initReal,
  switchBaby,
  addBaby,
  deleteBaby,
  babyAge,
  babyGender,
} from '../../lib/realStore'
import { fmtClock } from '../../lib/format'
import PhoneRealHome from './PhoneRealHome.vue'
import PhoneRealChat from './PhoneRealChat.vue'
import PhoneRealRecords from './PhoneRealRecords.vue'
import PhoneRealVaccines from './PhoneRealVaccines.vue'
import PhoneRealReports from './PhoneRealReports.vue'
import {
  Smartphone, Signal, Wifi, BatteryMedium, Baby, ChevronDown, Plus, X, Trash2, Check,
  LoaderCircle, WifiOff, RotateCw, Home, MessageCircle, ClipboardList, Syringe, FileText, Lock,
} from 'lucide-vue-next'

const timeText = computed(() => fmtClock(store.clock))
const canOp = computed(() => can(store.role, 'phone.operate'))
const overdueCount = computed(() => (real.vaccines.items || []).filter((v) => v.overdue).length)
const tabItems = computed(() => [
  { key: 'home', label: '首页', icon: Home },
  { key: 'chat', label: '对话', icon: MessageCircle, badge: real.state.waiting ? '!' : '' },
  { key: 'records', label: '记录', icon: ClipboardList },
  { key: 'vaccines', label: '疫苗', icon: Syringe, badge: overdueCount.value ? String(overdueCount.value) : '' },
  { key: 'reports', label: '报告', icon: FileText },
])

const babyForm = reactive({
  name: '',
  gender: 'male',
  birth_date: '',
  gestational_weeks: 40,
  birth_weight_kg: '',
})
const formErr = reactive({ msg: '' })
watch(
  () => real.sheet,
  (v) => {
    if (v === 'addBaby') {
      formErr.msg = ''
      babyForm.name = ''
      babyForm.gender = 'male'
      babyForm.birth_date = ''
      babyForm.gestational_weeks = 40
      babyForm.birth_weight_kg = ''
    }
  },
)
async function submitBaby() {
  if (!babyForm.name.trim()) return (formErr.msg = '请填写小名')
  if (!babyForm.birth_date) return (formErr.msg = '请选择出生日期')
  formErr.msg = ''
  await addBaby({ ...babyForm })
}
</script>

<template>
  <div class="relative z-10 flex h-full w-full flex-col items-center justify-center">
    <!-- 手机上方标题 -->
    <div class="mb-3 flex w-[300px] items-center justify-between xl:w-[312px]">
      <div class="flex items-center gap-2">
        <span class="grid h-7 w-7 place-items-center rounded-lg bg-white/[.06] text-sky-300 ring-1 ring-white/10">
          <Smartphone class="h-3.5 w-3.5" />
        </span>
        <div>
          <div class="text-[12px] font-semibold leading-tight text-white/90">家长端 App · 真实应用</div>
          <div class="mt-0.5 text-[10px] text-white/40">真实接口 /real → Postgres · Milvus · DeepSeek</div>
        </div>
      </div>
      <span
        class="flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] ring-1"
        :class="real.ready ? 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25' : 'bg-rose-400/10 text-rose-300 ring-rose-400/25'"
      >
        <span class="h-1.5 w-1.5 rounded-full live-dot" :class="real.ready ? 'bg-emerald-400' : 'bg-rose-400'"></span>
        {{ real.ready ? '真实数据' : '未连接' }}
      </span>
    </div>

    <!-- 手机外壳 -->
    <div class="phone-shell">
      <div class="phone-screen">
        <div class="pointer-events-none absolute left-1/2 top-[9px] z-20 h-[18px] w-[74px] -translate-x-1/2 rounded-full bg-slate-950"></div>

        <!-- 状态栏 -->
        <div class="relative z-10 flex h-9 shrink-0 items-center justify-between px-6 pt-1 text-slate-800">
          <span class="mono text-[11px] font-semibold">{{ timeText }}</span>
          <div class="flex items-center gap-1">
            <Signal class="h-3 w-3" />
            <Wifi class="h-3 w-3" />
            <BatteryMedium class="h-4 w-4" />
          </div>
        </div>

        <!-- 未连接 -->
        <div v-if="!real.ready" class="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-5 pb-10 text-center">
          <template v-if="real.connecting">
            <LoaderCircle class="h-6 w-6 animate-spin text-blue-600" />
            <div class="text-[12px] text-slate-500">正在登录真实后端并加载宝宝档案…</div>
          </template>
          <template v-else>
            <div class="grid h-11 w-11 place-items-center rounded-2xl bg-rose-50 text-rose-600">
              <WifiOff class="h-5 w-5" />
            </div>
            <div>
              <div class="text-[13px] font-semibold text-slate-800">真实后端未连接</div>
              <p class="mt-1 text-[11px] leading-relaxed text-slate-500">
                请先启动 <b class="text-slate-700">super-dad-ai</b> 后端（默认 8001）并确认虚拟机数据库可达：
              </p>
              <p class="mono mt-1.5 rounded-lg bg-slate-900/90 px-2 py-1.5 text-[10px] leading-relaxed text-emerald-300">
                cd E:\Show-demo\super-dad-ai\backend<br />.venv\Scripts\python.exe run.py 8001
              </p>
            </div>
            <p class="mono max-w-full rounded-lg bg-rose-50 px-2 py-1.5 text-[10px] text-rose-500">{{ real.error || '无法连接' }}</p>
            <button
              class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-[12px] font-medium text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
              @click="initReal()"
            >
              <RotateCw class="h-3.5 w-3.5" />重新连接
            </button>
          </template>
        </div>

        <!-- 已连接：真实家长端 -->
        <template v-else>
          <!-- App 头部 -->
          <div class="relative z-10 flex shrink-0 items-center justify-between gap-2 px-3.5 pb-2 pt-1">
            <div class="flex items-center gap-1.5">
              <span class="grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-blue-600 to-sky-400 text-white shadow-sm">
                <Baby class="h-3.5 w-3.5" />
              </span>
              <div class="leading-tight">
                <div class="text-[12px] font-semibold text-slate-900">超级奶爸AI</div>
                <div class="text-[9px] text-slate-400">{{ real.user?.username || 'demo' }} · 已登录</div>
              </div>
            </div>
            <button
              class="flex items-center gap-1 rounded-full border border-slate-200 bg-white/85 px-2 py-1 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur transition hover:border-blue-300"
              @click="real.sheet = 'babies'"
            >
              <span
                class="grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold text-white"
                :class="real.baby?.gender === 'male' ? 'bg-sky-500' : 'bg-rose-400'"
              >{{ real.baby?.name?.slice(0, 1) || '?' }}</span>
              <span class="max-w-[58px] truncate">{{ real.baby?.name || '添加宝宝' }}</span>
              <ChevronDown class="h-3 w-3 text-slate-400" />
            </button>
          </div>

          <!-- 只读提示 -->
          <div
            v-if="!canOp"
            class="relative z-10 mx-3 mb-1.5 flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] text-amber-800"
          >
            <Lock class="h-3 w-3 shrink-0" />
            只读视角：可浏览真实数据，对话与写入已禁用（服务端 RBAC 拦截）
          </div>

          <!-- 内容区 -->
          <div
            class="relative z-10 min-h-0 flex-1 overflow-x-hidden"
            :class="real.tab === 'chat' ? 'overflow-hidden' : 'overflow-y-auto'"
          >
            <div
              :class="real.tab === 'chat' ? 'flex h-full flex-col px-3 pb-1.5 pt-1' : 'flex min-h-full flex-col px-3 pb-3 pt-1'"
            >
              <PhoneRealHome v-if="real.tab === 'home'" @nav="(t) => (real.tab = t)" />
              <PhoneRealChat v-else-if="real.tab === 'chat'" />
              <PhoneRealRecords v-else-if="real.tab === 'records'" />
              <PhoneRealVaccines v-else-if="real.tab === 'vaccines'" />
              <PhoneRealReports v-else />
            </div>
          </div>

          <!-- 底部导航 -->
          <div class="relative z-10 flex shrink-0 items-center justify-around border-t border-slate-200/80 bg-white/90 px-1.5 pb-4 pt-1.5 backdrop-blur">
            <button
              v-for="t in tabItems"
              :key="t.key"
              class="relative flex w-[52px] flex-col items-center gap-0.5 rounded-xl py-1 transition"
              :class="real.tab === t.key ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'"
              @click="real.tab = t.key"
            >
              <span class="relative">
                <component :is="t.icon" class="h-[17px] w-[17px]" :stroke-width="real.tab === t.key ? 2.4 : 1.9" />
                <span
                  v-if="t.badge"
                  class="absolute -right-2 -top-1.5 grid h-[13px] min-w-[13px] place-items-center rounded-full bg-rose-500 px-0.5 text-[8px] font-bold leading-none text-white shadow-sm"
                >{{ t.badge }}</span>
              </span>
              <span class="text-[9.5px] font-medium">{{ t.label }}</span>
            </button>
          </div>
        </template>

        <!-- Home 指示条 -->
        <div class="pointer-events-none absolute bottom-[7px] left-1/2 z-20 h-[4px] w-[96px] -translate-x-1/2 rounded-full bg-slate-900/20"></div>

        <!-- 宝宝档案 Sheet -->
        <Transition name="fade">
          <div v-if="real.ready && (real.sheet === 'babies' || real.sheet === 'addBaby')" class="absolute inset-0 z-30 flex flex-col justify-end">
            <div class="absolute inset-0 bg-slate-900/45 backdrop-blur-[1px]" @click="real.sheet = null"></div>
            <div class="relative max-h-[86%] overflow-y-auto rounded-t-[26px] bg-white px-3.5 pb-5 pt-3 shadow-2xl">
              <div class="mx-auto mb-2.5 h-1 w-9 rounded-full bg-slate-200"></div>

              <template v-if="real.sheet === 'babies'">
                <div class="flex items-center justify-between">
                  <div>
                    <div class="text-[13px] font-semibold text-slate-900">宝宝档案</div>
                    <div class="mt-0.5 text-[10px] text-slate-400">来自 Postgres babies 表 · 共 {{ real.babies.length }} 个</div>
                  </div>
                  <button class="grid h-7 w-7 place-items-center rounded-full bg-slate-100 text-slate-500" @click="real.sheet = null">
                    <X class="h-3.5 w-3.5" />
                  </button>
                </div>

                <div class="mt-3 space-y-2">
                  <div
                    v-for="b in real.babies"
                    :key="b.id"
                    class="flex items-center gap-2.5 rounded-2xl border px-2.5 py-2.5 transition"
                    :class="b.id === real.babyId ? 'border-blue-300 bg-blue-50/60' : 'border-slate-200 bg-white hover:border-slate-300'"
                  >
                    <button class="flex min-w-0 flex-1 items-center gap-2.5 text-left" @click="switchBaby(b.id).then(() => (real.sheet = null))">
                      <span
                        class="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-bold text-white"
                        :class="b.gender === 'male' ? 'bg-gradient-to-br from-sky-500 to-blue-500' : 'bg-gradient-to-br from-rose-400 to-pink-500'"
                      >{{ b.name.slice(0, 1) }}</span>
                      <span class="min-w-0 flex-1">
                        <span class="flex items-center gap-1.5">
                          <span class="text-[12.5px] font-semibold text-slate-900">{{ b.name }}</span>
                          <span class="rounded bg-slate-100 px-1 py-[1px] text-[9px] text-slate-500">{{ babyGender(b) }}</span>
                          <span v-if="b.id === real.babyId" class="inline-flex items-center gap-0.5 rounded bg-blue-600 px-1 py-[1px] text-[8.5px] font-medium text-white">
                            <Check class="h-2 w-2" :stroke-width="3.5" />当前
                          </span>
                        </span>
                        <span class="mt-0.5 block truncate text-[10px] text-slate-400">
                          {{ babyAge(b) }} · {{ b.birth_date }} · 胎龄 {{ b.gestational_weeks }} 周
                        </span>
                      </span>
                    </button>
                    <button
                      class="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-500 disabled:opacity-30"
                      :disabled="!canOp"
                      title="删除宝宝（级联删除记录/疫苗/报告/记忆）"
                      @click="deleteBaby(b)"
                    >
                      <Trash2 class="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div v-if="!real.babies.length" class="rounded-xl border border-dashed border-slate-200 py-4 text-center text-[11px] text-slate-400">
                    还没有宝宝档案，点击下方按钮创建
                  </div>
                </div>

                <button
                  class="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 text-[12px] font-medium text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  :disabled="!canOp"
                  :title="canOp ? '' : '当前角色为只读视角'"
                  @click="real.sheet = 'addBaby'"
                >
                  <Plus class="h-3.5 w-3.5" />添加宝宝
                </button>
              </template>

              <template v-else>
                <div class="flex items-center justify-between">
                  <div>
                    <div class="text-[13px] font-semibold text-slate-900">添加宝宝</div>
                    <div class="mt-0.5 text-[10px] text-slate-400">创建后自动生成疫苗计划并切换到新宝宝</div>
                  </div>
                  <button class="grid h-7 w-7 place-items-center rounded-full bg-slate-100 text-slate-500" @click="real.sheet = 'babies'">
                    <X class="h-3.5 w-3.5" />
                  </button>
                </div>
                <div class="mt-3 space-y-2.5">
                  <div>
                    <label class="mb-1 block text-[10.5px] font-medium text-slate-500">小名</label>
                    <input
                      v-model="babyForm.name"
                      maxlength="20"
                      placeholder="例如：小满"
                      class="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                  <div class="grid grid-cols-2 gap-2.5">
                    <div>
                      <label class="mb-1 block text-[10.5px] font-medium text-slate-500">性别</label>
                      <div class="grid grid-cols-2 gap-1.5">
                        <button
                          v-for="g in [{ v: 'male', l: '男宝' }, { v: 'female', l: '女宝' }]"
                          :key="g.v"
                          class="h-9 rounded-xl border text-[12px] font-medium transition"
                          :class="babyForm.gender === g.v ? 'border-blue-400 bg-blue-50 text-blue-700' : 'border-slate-200 bg-slate-50/60 text-slate-500'"
                          @click="babyForm.gender = g.v"
                        >{{ g.l }}</button>
                      </div>
                    </div>
                    <div>
                      <label class="mb-1 block text-[10.5px] font-medium text-slate-500">出生日期</label>
                      <input
                        v-model="babyForm.birth_date"
                        type="date"
                        class="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-2.5 text-[11.5px] text-slate-800 outline-none focus:border-blue-400 focus:bg-white"
                      />
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-2.5">
                    <div>
                      <label class="mb-1 block text-[10.5px] font-medium text-slate-500">出生胎龄（周）</label>
                      <input
                        v-model="babyForm.gestational_weeks"
                        type="number"
                        min="24"
                        max="45"
                        class="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-[12px] text-slate-800 outline-none focus:border-blue-400 focus:bg-white"
                      />
                    </div>
                    <div>
                      <label class="mb-1 block text-[10.5px] font-medium text-slate-500">出生体重（kg）</label>
                      <input
                        v-model="babyForm.birth_weight_kg"
                        type="number"
                        step="0.01"
                        placeholder="可选"
                        class="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-[12px] text-slate-800 outline-none placeholder:text-slate-400 focus:border-blue-400 focus:bg-white"
                      />
                    </div>
                  </div>
                  <p v-if="formErr.msg" class="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[10.5px] text-rose-600">{{ formErr.msg }}</p>
                  <button
                    class="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 text-[12px] font-medium text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                    :disabled="!canOp"
                    @click="submitBaby()"
                  >
                    创建并切换
                  </button>
                </div>
              </template>
            </div>
          </div>
        </Transition>
      </div>
    </div>

    <!-- 手机下方提示 -->
    <div class="mt-3 hidden w-[300px] items-center justify-center gap-1.5 text-[10.5px] text-white/35 xl:w-[312px] [@media(min-height:760px)]:flex">
      <span class="h-1 w-1 rounded-full bg-sky-400/70"></span>
      这里没有固定脚本：自由对话、写记录、看报告都会真实落库
    </div>
  </div>
</template>
