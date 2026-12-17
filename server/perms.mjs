export const ROLES = {
  admin: {
    key: 'admin',
    label: '超级管理员',
    short: '管理员',
    desc: '拥有全部查看与处置权限：告警处置、报告重生成、知识库重建、家长端操作与审计审阅。',
  },
  ops: {
    key: 'ops',
    label: '运营专员',
    short: '运营',
    desc: '可处置告警、重生成报告、重建知识库、操作家长端、查看完整账号与审计日志。',
  },
  support: {
    key: 'support',
    label: '客服专员',
    short: '客服',
    desc: '可确认告警、操作家长端并查看完整账号，不可关闭告警、重生成报告或审阅审计。',
  },
  viewer: {
    key: 'viewer',
    label: '只读分析',
    short: '只读',
    desc: '仅可浏览监控数据、日志与家长端页面，所有写操作都会被服务端拒绝并记入审计。',
  },
}

export const PERM_LABELS = {
  'alert.ack': '确认告警',
  'alert.resolve': '关闭告警',
  'task.retry': '重新生成报告',
  'kb.reindex': '重建知识库索引',
  'phone.operate': '操作家长端',
  'user.contact': '查看完整账号',
  'audit.view': '查看审计日志',
}

export const ROLE_PERMS = {
  admin: ['alert.ack', 'alert.resolve', 'task.retry', 'kb.reindex', 'phone.operate', 'user.contact', 'audit.view'],
  ops: ['alert.ack', 'alert.resolve', 'task.retry', 'kb.reindex', 'phone.operate', 'user.contact', 'audit.view'],
  support: ['alert.ack', 'phone.operate', 'user.contact'],
  viewer: [],
}

export function roleOf(req) {
  const r = String(req.get('x-role') || 'admin').toLowerCase()
  return ROLES[r] ? r : 'admin'
}

export function can(role, perm) {
  return (ROLE_PERMS[role] || []).includes(perm)
}
