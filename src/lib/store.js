import { reactive } from 'vue'
import { api } from './api'
import { ROLE_MAP, can } from './roles'

const savedRole = (() => {
  try {
    return localStorage.getItem('sdc_role') || 'admin'
  } catch {
    return 'admin'
  }
})()

export const store = reactive({
  ready: false,
  error: null,
  role: ROLE_MAP[savedRole] ? savedRole : 'admin',
  view: 'overview',
  live: false,
  refreshing: false,
  lastUpdated: null,
  clock: Date.now(),

  // 真实数据库聚合的监控数据
  kpis: {},
  series: {},
  intents: [],
  agent: { traces: [], intentSources: [], toolTop: [], nodeCounts: [] },
  alerts: [],
  tasks: [],
  logs: [],
  system: { api: {}, db: {}, llm: {}, intent: {}, rag: {}, scheduler: {}, checkpoint: {} },
  activity: null,
  activities: [],

  // 角色相关
  users: [],
  usersCanContact: true,
  usersLoaded: false,
  audits: [],
  auditsAllowed: false,

  trendRange: '24h',

  toasts: [],
  confirm: { open: false, title: '', message: '', confirmText: '确认', danger: false, onConfirm: null },
})

// ------------------------------------------------------------------ Toast / Confirm
let toastSeq = 0
export function toast(message, type = 'info', duration = 3600) {
  const id = ++toastSeq
  store.toasts.push({ id, message, type })
  if (store.toasts.length > 5) store.toasts.shift()
  setTimeout(() => dismissToast(id), duration)
  return id
}
export function dismissToast(id) {
  const i = store.toasts.findIndex((t) => t.id === id)
  if (i >= 0) store.toasts.splice(i, 1)
}
export function openConfirm(opts) {
  store.confirm = {
    open: true,
    title: opts.title || '确认操作',
    message: opts.message || '',
    confirmText: opts.confirmText || '确认',
    danger: !!opts.danger,
    onConfirm: opts.onConfirm || null,
  }
}
export function closeConfirm() {
  store.confirm.open = false
  store.confirm.onConfirm = null
}

// ------------------------------------------------------------------ 数据应用
export function applyKpis(kpis) {
  if (kpis) store.kpis = kpis
  store.lastUpdated = Date.now()
}
export function applySeries(series) {
  if (series) store.series = series
}
export function applyAgent(agent) {
  if (agent) store.agent = agent
}
export function applySystem(system) {
  if (system) store.system = system
}
export function applyAlert(alert) {
  if (!alert) return
  const i = store.alerts.findIndex((a) => a.id === alert.id)
  if (i >= 0) store.alerts.splice(i, 1, { ...store.alerts[i], ...alert })
  else store.alerts.unshift(alert)
}
export function applyAlertsSync(alerts) {
  if (!Array.isArray(alerts)) return
  const prevOpen = new Set(store.alerts.filter((a) => a.status === 'open').map((a) => a.id))
  const hadData = store.alerts.length > 0
  store.alerts = alerts
  if (hadData) {
    for (const a of alerts) {
      if (a.status !== 'open' || prevOpen.has(a.id)) continue
      if (a.level === 'critical') toast(`新增严重告警：${a.title}`, 'error', 4800)
      else if (a.level === 'warning') toast(`新增告警：${a.title}`, 'warning', 3600)
    }
  }
  store.lastUpdated = Date.now()
}
export function applyTask(task) {
  if (!task) return
  const i = store.tasks.findIndex((t) => t.id === task.id)
  if (i >= 0) store.tasks.splice(i, 1, { ...store.tasks[i], ...task })
  else store.tasks.unshift(task)
}
export function applyTasksSync(tasks) {
  if (Array.isArray(tasks)) store.tasks = tasks
}
export function appendLog(log) {
  if (!log) return
  if (store.logs.some((l) => l.id === log.id)) return
  store.logs.push(log)
  if (store.logs.length > 320) store.logs.splice(0, store.logs.length - 320)
}
export function applyActivity(activity) {
  if (!activity) return
  store.activity = activity
  store.activities.unshift(activity)
  if (store.activities.length > 12) store.activities.length = 12
  store.lastUpdated = Date.now()
}

// ------------------------------------------------------------------ 加载
export async function loadBootstrap() {
  const d = await api('/api/bootstrap')
  store.kpis = d.kpis || {}
  store.series = d.series || {}
  store.intents = d.intents || []
  store.agent = d.agent || { traces: [], intentSources: [], toolTop: [], nodeCounts: [] }
  store.alerts = d.alerts || []
  store.tasks = d.tasks || []
  store.logs = d.logs || []
  store.system = d.system || {}
  store.activities = d.activities || []
  store.activity = store.activities[0] || null
  store.lastUpdated = Date.now()
  store.error = null
  store.ready = true
}

export async function loadUsers() {
  try {
    const d = await api('/api/users')
    store.users = d.items || []
    store.usersCanContact = !!d.canContact
    store.usersLoaded = true
  } catch {
    /* 保持已有数据 */
  }
}

export async function loadAudits() {
  if (!can(store.role, 'audit.view')) {
    store.audits = []
    store.auditsAllowed = false
    return
  }
  try {
    const d = await api('/api/audits')
    store.audits = d.items || []
    store.auditsAllowed = true
  } catch {
    store.audits = []
    store.auditsAllowed = false
  }
}

export async function refreshRoleScoped() {
  await Promise.all([loadUsers(), loadAudits()])
}

export async function setRole(next) {
  if (!ROLE_MAP[next] || next === store.role) return
  const from = store.role
  store.role = next
  try {
    localStorage.setItem('sdc_role', next)
  } catch {
    /* ignore */
  }
  connectStream()
  toast(`已切换为「${ROLE_MAP[next].label}」视角`, 'info', 2400)
  try {
    await api('/api/roles/switch', { method: 'POST', body: { from, to: next } })
  } catch {
    /* 审计失败不影响切换 */
  }
  await refreshRoleScoped()
}

export async function manualRefresh() {
  if (store.refreshing) return
  store.refreshing = true
  try {
    await loadBootstrap()
    await refreshRoleScoped()
    toast('已从真实数据库刷新', 'success', 1800)
  } catch (e) {
    toast(e.message || '刷新失败', 'error')
  } finally {
    store.refreshing = false
  }
}

let lastResetAt = 0
export async function applyReset(showToast = true) {
  if (Date.now() - lastResetAt < 1500) return
  lastResetAt = Date.now()
  try {
    await loadBootstrap()
    await refreshRoleScoped()
  } catch (e) {
    store.error = e.message
  }
  if (showToast) toast('控制台状态已重置，真实业务数据保持不变', 'success')
}

// ------------------------------------------------------------------ SSE
let es = null
let hadDisconnect = false
let usersReloadTimer = null
function scheduleUsersReload() {
  if (usersReloadTimer) return
  usersReloadTimer = setTimeout(() => {
    usersReloadTimer = null
    loadUsers()
  }, 500)
}

export function connectStream() {
  if (es) {
    try {
      es.close()
    } catch {
      /* ignore */
    }
    es = null
  }
  store.live = false
  const source = new EventSource(`/api/stream?role=${encodeURIComponent(store.role)}`)
  es = source

  source.onopen = async () => {
    const reconnect = hadDisconnect
    hadDisconnect = false
    if (es !== source) return
    store.live = true
    if (reconnect) {
      try {
        await loadBootstrap()
        await refreshRoleScoped()
      } catch {
        /* ignore */
      }
    }
  }
  source.onerror = () => {
    hadDisconnect = true
    if (es === source) store.live = false
  }

  const on = (evt, fn) => {
    source.addEventListener(evt, (e) => {
      try {
        fn(JSON.parse(e.data))
      } catch (err) {
        console.warn('[sse]', evt, err)
      }
    })
  }

  on('kpis', (d) => applyKpis(d.kpis))
  on('series', (d) => applySeries(d.series))
  on('intents', (d) => {
    if (d.intents) store.intents = d.intents
  })
  on('agent', (d) => applyAgent(d.agent))
  on('system', (d) => applySystem(d.system))
  on('alerts_sync', (d) => applyAlertsSync(d.alerts))
  on('tasks_sync', (d) => applyTasksSync(d.tasks))
  on('alert', (d) => d.alert && applyAlert(d.alert))
  on('task', (d) => applyTask(d.task))
  on('log', (d) => appendLog(d.log))
  on('activity', (d) => {
    if (d.activity) {
      applyActivity(d.activity)
      scheduleUsersReload()
    }
  })
  on('audit', (d) => {
    if (!d.audit) return
    if (!can(store.role, 'audit.view')) return
    if (store.audits.some((a) => a.id === d.audit.id)) return
    store.audits.unshift(d.audit)
    if (store.audits.length > 150) store.audits.pop()
  })
  on('reset', () => applyReset(false))
}

export async function initApp() {
  try {
    await loadBootstrap()
    connectStream()
    refreshRoleScoped()
  } catch (e) {
    store.error = e.message || '初始化失败'
  }
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}
