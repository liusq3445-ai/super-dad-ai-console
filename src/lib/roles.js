export const ROLES = [
  {
    key: 'admin',
    label: '超级管理员',
    short: '管理员',
    avatar: '管',
    tag: '全量权限',
    desc: '全部查看与处置权限：告警处置、报告重生成、知识库重建、家长端操作与审计审阅。',
    ring: 'from-blue-600 to-indigo-500',
    text: 'text-blue-700',
    bg: 'bg-blue-50',
  },
  {
    key: 'ops',
    label: '运营专员',
    short: '运营',
    avatar: '运',
    tag: '运营处置',
    desc: '可处置告警、重生成报告、重建知识库、操作家长端、查看完整账号与审计日志。',
    ring: 'from-violet-600 to-indigo-500',
    text: 'text-violet-700',
    bg: 'bg-violet-50',
  },
  {
    key: 'support',
    label: '客服专员',
    short: '客服',
    avatar: '客',
    tag: '确认 + 家长端',
    desc: '可确认告警、操作家长端并查看完整账号，不可关闭告警、重生成报告或审阅审计。',
    ring: 'from-emerald-600 to-teal-500',
    text: 'text-emerald-700',
    bg: 'bg-emerald-50',
  },
  {
    key: 'viewer',
    label: '只读分析',
    short: '只读',
    avatar: '只',
    tag: '只读',
    desc: '仅可浏览监控数据、日志与家长端页面，所有写操作都会被服务端拒绝并记入审计。',
    ring: 'from-slate-600 to-slate-500',
    text: 'text-slate-700',
    bg: 'bg-slate-100',
  },
]

export const ROLE_MAP = Object.fromEntries(ROLES.map((r) => [r.key, r]))

export const PERMISSIONS = [
  { key: 'alert.ack', label: '确认告警', desc: '将待处理告警标记为「处理中」' },
  { key: 'alert.resolve', label: '关闭告警', desc: '将告警闭环为「已关闭」' },
  { key: 'task.retry', label: '重新生成报告', desc: '调用真实后端重新生成日报/周报' },
  { key: 'kb.reindex', label: '重建知识库索引', desc: '重建 Milvus + Postgres 育儿知识索引' },
  { key: 'phone.operate', label: '操作家长端', desc: '在手机模拟器中发起对话、写记录、管理宝宝' },
  { key: 'user.contact', label: '查看完整账号', desc: '查看完整用户名（否则脱敏显示）' },
  { key: 'audit.view', label: '查看审计日志', desc: '查看角色操作与越权尝试记录' },
]

export const PERM_LABELS = Object.fromEntries(PERMISSIONS.map((p) => [p.key, p.label]))

export const ROLE_PERMS = {
  admin: ['alert.ack', 'alert.resolve', 'task.retry', 'kb.reindex', 'phone.operate', 'user.contact', 'audit.view'],
  ops: ['alert.ack', 'alert.resolve', 'task.retry', 'kb.reindex', 'phone.operate', 'user.contact', 'audit.view'],
  support: ['alert.ack', 'phone.operate', 'user.contact'],
  viewer: [],
}

export function can(role, perm) {
  return (ROLE_PERMS[role] || []).includes(perm)
}

export function roleMeta(role) {
  return ROLE_MAP[role] || ROLES[0]
}
