<script setup>
import { computed } from 'vue'
import { store, setRole } from '../../lib/store'
import { ROLES, PERMISSIONS, ROLE_PERMS, roleMeta, can as canRole } from '../../lib/roles'
import { fmtDateTime, timeAgo } from '../../lib/format'
import UiBadge from '../ui/UiBadge.vue'
import UiButton from '../ui/UiButton.vue'
import { ShieldCheck, Check, X, Lock, History, KeyRound } from 'lucide-vue-next'

const ago = (ts) => timeAgo(ts, store.clock)
const roleName = computed(() => roleMeta(store.role).label)

function switchRole(key) {
  if (key === store.role) return
  setRole(key)
}
</script>

<template>
  <div class="space-y-3.5">
    <!-- 角色卡片 -->
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
      <button
        v-for="r in ROLES"
        :key="r.key"
        class="card p-3.5 text-left transition"
        :class="store.role === r.key ? 'border-blue-300 ring-2 ring-blue-500/10' : 'hover:border-slate-300 hover:shadow-md'"
        :title="store.role === r.key ? '当前视角' : `切换为「${r.label}」视角`"
        @click="switchRole(r.key)"
      >
        <div class="flex items-start gap-2.5">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br text-[13px] font-bold text-white shadow-sm" :class="r.ring">
            {{ r.avatar }}
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[13px] font-semibold text-slate-900">{{ r.label }}</span>
              <span class="rounded bg-slate-100 px-1.5 py-[1px] text-[9.5px] text-slate-500">{{ r.tag }}</span>
              <span
                v-if="store.role === r.key"
                class="ml-auto inline-flex items-center gap-1 rounded-full bg-blue-50 px-1.5 py-[1px] text-[9.5px] font-medium text-blue-700"
              >
                <span class="h-1.5 w-1.5 rounded-full bg-blue-600 live-dot"></span>当前视角
              </span>
            </div>
            <p class="mt-1 text-[11px] leading-relaxed text-slate-500">{{ r.desc }}</p>
            <div class="mt-2 flex items-center justify-between gap-2">
              <span class="mono truncate text-[10px] text-slate-400">
                {{ r.key }} · {{ ROLE_PERMS[r.key]?.length || 0 }} / {{ PERMISSIONS.length }} 项权限
              </span>
              <span class="shrink-0 text-[10.5px] font-medium" :class="store.role === r.key ? 'text-slate-400' : 'text-blue-600'">
                {{ store.role === r.key ? '使用中' : '切换 →' }}
              </span>
            </div>
          </div>
        </div>
      </button>
    </div>

    <!-- 权限矩阵 -->
    <section class="card overflow-hidden">
      <div class="card-head">
        <div>
          <div class="card-title flex items-center gap-1.5"><KeyRound class="h-3.5 w-3.5 text-blue-600" />角色权限矩阵</div>
          <div class="card-sub mt-0.5">{{ PERMISSIONS.length }} 个权限点由服务端 requirePerm 中间件校验，前端仅做按钮禁用提示</div>
        </div>
        <span class="hidden text-[10.5px] text-slate-400 sm:block">高亮列为当前角色</span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[620px] border-collapse text-left">
          <thead>
            <tr class="border-y border-slate-100 bg-slate-50/60 text-[10.5px] text-slate-400">
              <th class="px-4 py-2.5 font-medium">权限点</th>
              <th
                v-for="r in ROLES"
                :key="r.key"
                class="px-3 py-2.5 text-center font-medium transition-colors"
                :class="store.role === r.key ? 'bg-blue-50/70 text-blue-700' : ''"
              >
                {{ r.label }}
                <div class="mono text-[9px] font-normal" :class="store.role === r.key ? 'text-blue-400' : 'text-slate-300'">{{ r.key }}</div>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-50">
            <tr v-for="p in PERMISSIONS" :key="p.key" class="text-[12px] transition hover:bg-slate-50/60">
              <td class="px-4 py-2.5">
                <div class="font-medium text-slate-800">{{ p.label }}</div>
                <div class="mt-0.5 text-[10.5px] text-slate-400">{{ p.desc }} · <span class="mono">{{ p.key }}</span></div>
              </td>
              <td
                v-for="r in ROLES"
                :key="r.key"
                class="px-3 py-2.5 text-center"
                :class="store.role === r.key ? 'bg-blue-50/40' : ''"
              >
                <span
                  v-if="canRole(r.key, p.key)"
                  class="inline-grid h-5 w-5 place-items-center rounded-full bg-emerald-50 text-emerald-600"
                  title="拥有该权限"
                >
                  <Check class="h-3 w-3" :stroke-width="3" />
                </span>
                <span v-else class="inline-grid h-5 w-5 place-items-center rounded-full bg-slate-50 text-slate-300" title="无该权限">
                  <X class="h-3 w-3" />
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- 审计日志 -->
    <section class="card overflow-hidden">
      <div class="card-head">
        <div>
          <div class="card-title flex items-center gap-1.5"><History class="h-3.5 w-3.5 text-violet-600" />操作审计日志</div>
          <div class="card-sub mt-0.5">记录角色切换、告警处置、报告重生成、知识库重建、家长端操作与越权尝试（denied）</div>
        </div>
        <div class="flex items-center gap-2">
          <template v-if="store.auditsAllowed">
            <UiBadge tone="green" size="sm" dot>有查看权限</UiBadge>
            <span class="hidden text-[10.5px] text-slate-400 sm:inline">共 {{ store.audits.length }} 条 · 实时追加</span>
          </template>
          <UiBadge v-else tone="amber" size="sm" dot>无查看权限</UiBadge>
        </div>
      </div>

      <!-- 无权限 -->
      <div
        v-if="!store.auditsAllowed"
        class="mx-4 mb-4 flex flex-col items-center gap-2 rounded-xl border border-dashed border-amber-200 bg-amber-50/50 px-4 py-10 text-center"
      >
        <span class="grid h-10 w-10 place-items-center rounded-full bg-amber-100 text-amber-600">
          <Lock class="h-5 w-5" />
        </span>
        <div class="text-[12.5px] font-semibold text-slate-800">当前角色「{{ roleName }}」没有「查看审计日志」权限</div>
        <p class="max-w-[440px] text-[11.5px] leading-relaxed text-slate-500">
          审计接口由服务端 <span class="mono text-[10.5px]">requirePerm('audit.view')</span> 保护，未授权请求返回 403 并记入审计日志。
          切换为「超级管理员」或「运营专员」可查看全部操作留痕。
        </p>
        <UiButton size="sm" variant="primary" class="mt-1.5" @click="switchRole('admin')">
          <ShieldCheck class="h-3.5 w-3.5" />切换到超级管理员
        </UiButton>
      </div>

      <!-- 有权限：表格 -->
      <div v-else class="overflow-x-auto">
        <div class="dark-scroll max-h-[400px] overflow-y-auto">
          <table class="w-full min-w-[760px] border-collapse text-left">
            <thead class="sticky top-0 z-10">
              <tr class="border-y border-slate-100 text-[10.5px] text-slate-400">
                <th class="bg-slate-50 px-4 py-2.5 font-medium">时间</th>
                <th class="bg-slate-50 px-3 py-2.5 font-medium">操作人</th>
                <th class="bg-slate-50 px-3 py-2.5 font-medium">操作</th>
                <th class="bg-slate-50 px-3 py-2.5 font-medium">对象</th>
                <th class="bg-slate-50 px-3 py-2.5 font-medium">结果</th>
                <th class="bg-slate-50 px-4 py-2.5 font-medium">来源 IP</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-50">
              <tr
                v-for="a in store.audits"
                :key="a.id"
                class="text-[11.5px] transition hover:bg-slate-50/70"
                :class="a.result === 'denied' ? 'bg-rose-50/40' : ''"
              >
                <td class="whitespace-nowrap px-4 py-2.5">
                  <div class="mono text-[10.5px] text-slate-600">{{ fmtDateTime(a.ts) }}</div>
                  <div class="text-[10px] text-slate-400">{{ ago(a.ts) }}</div>
                </td>
                <td class="whitespace-nowrap px-3 py-2.5">
                  <span class="inline-flex items-center gap-1.5">
                    <span
                      class="grid h-5 w-5 place-items-center rounded-full bg-gradient-to-br text-[9px] font-bold text-white"
                      :class="roleMeta(a.actorRole).ring"
                    >{{ roleMeta(a.actorRole).avatar }}</span>
                    <span class="text-slate-700">{{ roleMeta(a.actorRole).label }}</span>
                  </span>
                </td>
                <td class="whitespace-nowrap px-3 py-2.5 font-medium text-slate-800">{{ a.action }}</td>
                <td class="max-w-[280px] px-3 py-2.5">
                  <div class="truncate text-slate-600" :title="a.target">{{ a.target }}</div>
                </td>
                <td class="px-3 py-2.5">
                  <UiBadge :tone="a.result === 'denied' ? 'red' : 'green'" size="sm" dot>
                    {{ a.result === 'denied' ? '已拒绝' : '成功' }}
                  </UiBadge>
                </td>
                <td class="mono whitespace-nowrap px-4 py-2.5 text-[10.5px] text-slate-400">{{ a.ip }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  </div>
</template>
