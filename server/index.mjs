// 超级奶爸AI · 真实数据运营监控台（BFF）
// - 直接连接真实 PostgreSQL（superdad 库）聚合监控数据
// - 代理真实 FastAPI 后端（默认 127.0.0.1:8001），家长端手机模拟器的一切操作都走真实接口
import express from 'express'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { REAL_API, REAL_DB, DEMO_USER, DEMO_PASS } from './config.mjs'
import { ROLES, PERM_LABELS, roleOf, can } from './perms.mjs'
import {
  initOverlay,
  buildSnapshot,
  listFamilies,
  listAudits,
  addAuditDb,
  setAlertState,
  clearOverlay,
  loadAlertStates,
  getDbOverview,
  ACTIVITY_META,
} from './realdb.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || process.env.API_PORT || 8787)
const HOST = process.env.HOST || '0.0.0.0' // 默认允许局域网访问；HOST=127.0.0.1 可限制仅本机
const DIST_DIR = path.join(__dirname, '..', 'dist')

const fmtInt = (n) => Number(n).toLocaleString('en-US')
const isoNow = () => new Date().toISOString()
const normIp = (ip) => String(ip || '127.0.0.1').replace(/^::ffff:/, '').replace(/^::1$/, '127.0.0.1')

// ------------------------------------------------------------------ 运行期状态
const clients = new Set()
let lastSnapshot = null
let healthCache = { api: { ok: false, url: REAL_API }, db: { ok: false }, llm: { ok: false }, intent: { ok: false }, rag: { ok: false }, scheduler: {}, checkedAt: null }
let babyStates = {}
let dbError = ''
let consoleLogs = []
let logSeq = 0
let activityLog = []
let lastHashes = {}
let lastLogIds = new Set()
let demoToken = ''
let ticking = false
let tickQueued = false
let tickTimer = null

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for (const c of clients) {
    if (event === 'audit' && !can(c.role, 'audit.view')) continue
    try {
      c.res.write(payload)
    } catch {
      /* 断开的连接会在 close 回调里清理 */
    }
  }
}

function broadcastIfChanged(key, value, event, data) {
  const hash = JSON.stringify(value)
  if (lastHashes[key] === hash) return
  lastHashes[key] = hash
  broadcast(event, data)
}

function pushConsoleLog(level, source, message) {
  logSeq += 1
  const entry = {
    id: `lg-c${logSeq}`,
    ts: isoNow(),
    level,
    source,
    message,
    traceId: `con_${logSeq}`,
  }
  consoleLogs.push(entry)
  if (consoleLogs.length > 80) consoleLogs.splice(0, consoleLogs.length - 80)
  return entry
}

async function addAudit(actorRole, action, target, result = 'success', ip = '127.0.0.1') {
  try {
    const entry = await addAuditDb(actorRole, action, target, result, ip)
    broadcast('audit', { audit: entry })
    return entry
  } catch (e) {
    console.warn('[audit]', e.message)
    return null
  }
}

// ------------------------------------------------------------------ 真实后端健康检查
async function fetchHealth() {
  const checkedAt = isoNow()
  try {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 9000)
    const res = await fetch(`${REAL_API}/api/health`, { signal: ctl.signal })
    clearTimeout(timer)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const h = await res.json()
    healthCache = {
      api: { ok: true, url: REAL_API },
      db: { ok: !!h.db?.ok, error: h.db?.error || '', host: REAL_DB.host, port: REAL_DB.port, database: REAL_DB.database },
      llm: { ok: !!h.llm?.ok, provider: h.llm?.provider || '—', model: h.llm?.model || '—', sample: h.llm?.sample || '' },
      intent: {
        ok: !!h.intent?.ready,
        ready: !!h.intent?.ready,
        labels: h.intent?.labels || [],
        threshold: h.intent?.threshold ?? null,
        path: String(h.intent?.path || '').split(/[\\/]/).slice(-3).join('/'),
        fallback: h.intent?.fallback || 'none',
      },
      rag: {
        ok: !!h.rag?.milvus_ok,
        milvus_ok: !!h.rag?.milvus_ok,
        collection: h.rag?.collection || '',
        embed_model: h.rag?.embed_model || '',
        embed_dim: h.rag?.embed_dim || null,
      },
      scheduler: { enabled: !!h.scheduler?.enabled, next_run: h.scheduler?.next_run || null, cron: h.scheduler?.cron || '' },
      checkedAt,
    }
  } catch (e) {
    healthCache = {
      api: { ok: false, url: REAL_API, error: e.name === 'AbortError' ? '请求超时' : e.message || '连接失败' },
      db: { ok: false, error: '真实后端不可达', host: REAL_DB.host, port: REAL_DB.port, database: REAL_DB.database },
      llm: { ok: false, provider: '—', model: '—' },
      intent: { ok: false, ready: false, labels: [] },
      rag: { ok: false, milvus_ok: false },
      scheduler: { enabled: false },
      checkedAt,
    }
  }
  return healthCache
}

function buildSystemObj() {
  const h = healthCache
  return {
    api: h.api,
    db: { ...(h.db || {}), host: REAL_DB.host, port: REAL_DB.port, database: REAL_DB.database, consolePool: !dbError },
    llm: h.llm || { ok: false },
    intent: h.intent || { ok: false },
    rag: h.rag || { ok: false },
    scheduler: h.scheduler || {},
    checkpoint: { ok: !!h.api?.ok, threads: lastSnapshot?.agent?.checkpointThreads ?? null },
    checkedAt: h.checkedAt || isoNow(),
    realApi: REAL_API,
  }
}

// ------------------------------------------------------------------ 真实后端登录（控制台执行运营动作时使用）
async function realLogin(force = false) {
  if (demoToken && !force) return demoToken
  const res = await fetch(`${REAL_API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: DEMO_USER, password: DEMO_PASS }),
  })
  if (!res.ok) throw new Error(`真实后端登录失败 HTTP ${res.status}`)
  const data = await res.json()
  demoToken = data.token
  return demoToken
}

async function fetchBabyStates() {
  if (!healthCache.api?.ok) return {}
  try {
    let token = await realLogin()
    const r = await fetch(`${REAL_API}/api/babies`, { headers: { Authorization: `Bearer ${token}` } })
    if (r.status === 401) {
      token = await realLogin(true)
      return fetchBabyStates()
    }
    if (!r.ok) return {}
    const babies = await r.json()
    const states = {}
    await Promise.all(
      babies.map(async (b) => {
        try {
          const sr = await fetch(`${REAL_API}/api/chat/state?baby_id=${b.id}`, {
            headers: { Authorization: `Bearer ${token}` },
          })
          if (sr.ok) {
            const s = await sr.json()
            states[b.id] = {
              waiting: !!s.waiting,
              pending: s.pending || {},
              messages: s.messages || 0,
              babyName: b.name,
            }
          }
        } catch {
          /* 单个宝宝状态读取失败不影响整体 */
        }
      }),
    )
    return states
  } catch {
    return {}
  }
}

// ------------------------------------------------------------------ 快照轮询与实时推送
function headlineOf(deltas) {
  const byKey = Object.fromEntries(deltas.map((d) => [d.key, d]))
  if (byKey.recordsToday && byKey.chatToday) return '家长端一轮真实对话已写入数据库（照护记录 + 对话消息）'
  if (byKey.recordsToday && byKey.vaccineDone) return '家长确认后疫苗计划与照护数据已更新'
  if (byKey.recordsToday) return '新照护记录已写入 care_records'
  if (byKey.chatToday) return 'AI 对话消息已写入 chat_messages'
  if (byKey.pendingConfirms) {
    return byKey.pendingConfirms.after > byKey.pendingConfirms.before
      ? '写操作已通过 interrupt 挂起在 checkpoint，等待家长确认'
      : '确认门已恢复，挂起动作已消费'
  }
  if (byKey.vaccineDone) return '疫苗接种登记已确认，vaccine_plan 已更新'
  if (byKey.reportsTotal) return '新报告已生成并写入 daily_reports'
  if (byKey.openAlerts) {
    return byKey.openAlerts.after > byKey.openAlerts.before ? '检测到新的风险信号，已派生告警' : '告警已处置，待处理数下降'
  }
  if (byKey.milkToday) return '今日奶量汇总已更新'
  if (byKey.kbDocs || byKey.guardTotal) return '编排指标已更新'
  return '监控数据已随真实操作更新'
}

function diffMetrics(prev, next) {
  const out = []
  for (const [k, meta] of Object.entries(ACTIVITY_META)) {
    const b = prev[k]
    const a = next[k]
    if (b === a || b == null || a == null) continue
    const raw = a - b
    const inc = raw > 0
    let tone = 'neutral'
    if (meta.tone === 'good-up') tone = inc ? 'good' : 'neutral'
    else if (meta.tone === 'bad-up') tone = inc ? 'bad' : 'good'
    const decimals = meta.decimals || 0
    const fmtV = (v) => (decimals ? Number(v).toFixed(decimals) : fmtInt(v))
    out.push({
      key: k,
      label: meta.label,
      unit: meta.unit,
      before: b,
      after: a,
      beforeText: fmtV(b),
      afterText: fmtV(a),
      delta: raw,
      deltaText: `${raw > 0 ? '+' : ''}${decimals ? raw.toFixed(decimals) : fmtInt(raw)}`,
      direction: raw > 0 ? 'up' : raw < 0 ? 'down' : 'flat',
      tone,
    })
  }
  return out
}

async function tick() {
  if (ticking) {
    tickQueued = true
    return
  }
  ticking = true
  try {
    babyStates = await fetchBabyStates()
    const snap = await buildSnapshot({ babyStates, health: healthCache, extraLogs: consoleLogs })
    dbError = ''

    if (lastSnapshot?.metrics) {
      const deltas = diffMetrics(lastSnapshot.metrics, snap.metrics)
      if (deltas.length) {
        const activity = { ts: isoNow(), deltas, headline: headlineOf(deltas) }
        activityLog.unshift(activity)
        if (activityLog.length > 12) activityLog.length = 12
        broadcast('activity', { activity })
      }
    }

    broadcastIfChanged('kpis', snap.kpis, 'kpis', { kpis: snap.kpis })
    broadcastIfChanged('series', snap.series, 'series', { series: snap.series })
    broadcastIfChanged('intents', snap.intents, 'intents', { intents: snap.intents })
    broadcastIfChanged('agent', snap.agent, 'agent', { agent: snap.agent })
    broadcastIfChanged('alerts', stripVolatile(snap.alerts), 'alerts_sync', { alerts: snap.alerts })
    broadcastIfChanged('tasks', stripVolatile(snap.tasks), 'tasks_sync', { tasks: snap.tasks })

    const newLogs = snap.logs.filter((l) => !lastLogIds.has(l.id))
    for (const l of newLogs) broadcast('log', { log: l })
    lastLogIds = new Set(snap.logs.map((l) => l.id))

    const sys = buildSystemObj()
    broadcastIfChanged('system', { ...sys, checkedAt: '' }, 'system', { system: sys })

    lastSnapshot = snap
  } catch (e) {
    dbError = e.message || '数据库查询失败'
    console.warn('[tick]', dbError)
    const sys = buildSystemObj()
    broadcastIfChanged('system_db', { ...sys, checkedAt: '', consolePool: false }, 'system', { system: sys })
  } finally {
    ticking = false
    if (tickQueued) {
      tickQueued = false
      tickSoon(120)
    }
  }
}

// 任务/告警里的时间字段每次重算会抖动，比较时去掉易变字段
function stripVolatile(list) {
  return list.map((x) => {
    const { finishedAt, updatedAt, ...rest } = x
    return rest
  })
}

function tickSoon(ms = 250) {
  if (tickTimer) return
  tickTimer = setTimeout(() => {
    tickTimer = null
    tick().catch(() => {})
  }, ms)
}

async function ensureSnapshot() {
  if (lastSnapshot) return lastSnapshot
  await tick()
  if (!lastSnapshot) throw new Error(dbError || '无法读取 PostgreSQL 数据')
  return lastSnapshot
}

// ------------------------------------------------------------------ Express 应用
const app = express()
app.disable('x-powered-by')
app.use('/api', express.json({ limit: '1mb' }))

function requirePerm(perm) {
  return async (req, res, next) => {
    const role = roleOf(req)
    if (can(role, perm)) return next()
    const label = PERM_LABELS[perm] || perm
    await addAudit(role, label, `${req.method} ${req.originalUrl}`, 'denied', normIp(req.ip))
    pushConsoleLog('WARN', 'rbac-guard', `越权拦截 · 角色 ${role} 缺少权限 ${perm}（${label}）· ${req.method} ${req.originalUrl}`)
    tickSoon(200)
    res.status(403).json({
      error: `当前角色「${ROLES[role].label}」没有「${label}」权限，请切换为有权限的角色后再试`,
      permission: perm,
      role,
    })
  }
}

// ------------------------------------------------------------------ 监控 API
app.get('/api/health', async (req, res) => {
  res.json({
    ok: true,
    db: !dbError,
    realApi: REAL_API,
    checkedAt: healthCache.checkedAt,
  })
})

app.get('/api/bootstrap', async (req, res) => {
  try {
    const snap = await ensureSnapshot()
    res.json({
      kpis: snap.kpis,
      series: snap.series,
      intents: snap.intents,
      agent: snap.agent,
      alerts: snap.alerts,
      tasks: snap.tasks,
      logs: snap.logs,
      system: buildSystemObj(),
      activities: activityLog,
      meta: {
        realApi: REAL_API,
        db: { host: REAL_DB.host, port: REAL_DB.port, database: REAL_DB.database },
        startedAt: isoNow(),
      },
    })
  } catch (e) {
    res.status(503).json({ error: e.message || '无法连接真实数据库' })
  }
})

app.get('/api/users', async (req, res) => {
  try {
    const role = roleOf(req)
    const data = await listFamilies({ canContact: can(role, 'user.contact') })
    res.json({ ...data, role })
  } catch (e) {
    res.status(503).json({ error: e.message || '读取宝宝档案失败' })
  }
})

app.get('/api/db', async (req, res) => {
  try {
    const data = await getDbOverview()
    res.json({ ...data, system: buildSystemObj() })
  } catch (e) {
    res.status(503).json({ error: e.message || '读取数据库概览失败' })
  }
})

app.get('/api/audits', requirePerm('audit.view'), async (req, res) => {
  try {
    const items = await listAudits(150)
    res.json({ items })
  } catch (e) {
    res.status(503).json({ error: e.message || '读取审计日志失败' })
  }
})

app.post('/api/alerts/:id/ack', requirePerm('alert.ack'), async (req, res) => {
  try {
    const snap = await ensureSnapshot()
    const alert = snap.alerts.find((a) => a.id === req.params.id)
    if (!alert) return res.status(404).json({ error: '告警不存在或已自动恢复' })
    if (alert.status === 'resolved') return res.status(409).json({ error: '该告警已关闭' })
    const role = roleOf(req)
    await setAlertState(alert.id, 'acked', role)
    await addAudit(role, '确认告警', `${alert.id} · ${alert.title}`, 'success', normIp(req.ip))
    pushConsoleLog('INFO', 'console', `告警 ${alert.id} 已由「${ROLES[role].label}」确认，转入处理中`)
    await tick()
    const next = lastSnapshot.alerts.find((a) => a.id === alert.id) || null
    res.json({ ok: true, alert: next, kpis: lastSnapshot.kpis })
  } catch (e) {
    res.status(503).json({ error: e.message || '操作失败' })
  }
})

app.post('/api/alerts/:id/resolve', requirePerm('alert.resolve'), async (req, res) => {
  try {
    const snap = await ensureSnapshot()
    const alert = snap.alerts.find((a) => a.id === req.params.id)
    if (!alert) return res.status(404).json({ error: '告警不存在或已自动恢复' })
    if (alert.status === 'resolved') return res.status(409).json({ error: '该告警已关闭' })
    const role = roleOf(req)
    await setAlertState(alert.id, 'resolved', role)
    await addAudit(role, '关闭告警', `${alert.id} · ${alert.title}`, 'success', normIp(req.ip))
    pushConsoleLog('INFO', 'console', `告警 ${alert.id} 已由「${ROLES[role].label}」关闭，处置闭环完成`)
    await tick()
    const next = lastSnapshot.alerts.find((a) => a.id === alert.id) || null
    res.json({ ok: true, alert: next, kpis: lastSnapshot.kpis })
  } catch (e) {
    res.status(503).json({ error: e.message || '操作失败' })
  }
})

app.post('/api/tasks/:id/regenerate', requirePerm('task.retry'), async (req, res) => {
  try {
    const snap = await ensureSnapshot()
    const task = snap.tasks.find((t) => t.id === req.params.id)
    if (!task) return res.status(404).json({ error: '任务不存在' })
    if (task.kind !== 'report') return res.status(400).json({ error: '仅报告生成任务支持重新生成' })
    const role = roleOf(req)
    const token = await realLogin()
    const r = await fetch(`${REAL_API}/api/reports/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        baby_id: task.babyId,
        report_type: task.reportType === 'weekly' ? 'weekly' : 'daily',
        days_ago: task.daysAgo || 0,
      }),
    })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) {
      const msg = body.detail || body.error || `真实后端返回 HTTP ${r.status}`
      await addAudit(role, '重新生成报告', `${task.id} · ${task.babyName}`, 'failed', normIp(req.ip))
      pushConsoleLog('ERROR', 'report-engine', `重新生成报告失败 · ${task.id} · ${msg}`)
      tickSoon(200)
      return res.status(502).json({ error: `报告生成失败：${msg}` })
    }
    await addAudit(role, '重新生成报告', `${task.id} · ${task.babyName} · ${task.type}`, 'success', normIp(req.ip))
    pushConsoleLog('INFO', 'report-engine', `已重新生成 ${task.type} · ${task.babyName}`)
    await tick()
    res.json({ ok: true, report: body, tasks: lastSnapshot.tasks })
  } catch (e) {
    res.status(502).json({ error: e.message || '报告生成失败' })
  }
})

app.post('/api/kb/reindex', requirePerm('kb.reindex'), async (req, res) => {
  try {
    const role = roleOf(req)
    const r = await fetch(`${REAL_API}/api/admin/reindex`, { method: 'POST' })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) {
      await addAudit(role, '重建知识库索引', 'kb_docs / superdad_kb', 'failed', normIp(req.ip))
      pushConsoleLog('ERROR', 'rag-indexer', `知识库索引重建失败：${body.detail || body.error || 'HTTP ' + r.status}`)
      tickSoon(200)
      return res.status(502).json({ error: body.detail || body.error || `索引重建失败（HTTP ${r.status}）` })
    }
    await addAudit(role, '重建知识库索引', `kb_docs / ${'superdad_kb'}`, 'success', normIp(req.ip))
    pushConsoleLog('INFO', 'rag-indexer', `知识库索引重建完成：${JSON.stringify(body).slice(0, 120)}`)
    await tick()
    res.json({ ok: true, result: body })
  } catch (e) {
    res.status(502).json({ error: e.message || '索引重建失败' })
  }
})

app.post('/api/roles/switch', async (req, res) => {
  try {
    const role = roleOf(req)
    const from = String(req.body?.from || '')
    const to = String(req.body?.to || role)
    await addAudit(role, '切换角色视角', `${from || '—'} → ${to}`, 'success', normIp(req.ip))
    pushConsoleLog('INFO', 'console', `角色视角切换：${from || '—'} → ${to}`)
    tickSoon(200)
    res.json({ ok: true })
  } catch (e) {
    res.status(500).json({ error: e.message || '切换失败' })
  }
})

app.post('/api/admin/reset', async (req, res) => {
  try {
    await clearOverlay()
    consoleLogs = []
    activityLog = []
    lastLogIds = new Set()
    pushConsoleLog('INFO', 'console', '控制台状态已重置：告警处置与审计覆盖已清空，真实业务数据保持不变')
    await tick()
    broadcast('reset', { ts: isoNow() })
    res.json({ ok: true })
  } catch (e) {
    res.status(503).json({ error: e.message || '重置失败' })
  }
})

// ------------------------------------------------------------------ 真实后端反向代理（含 SSE 流式转发）
function realActionLabel(method, p) {
  if (method === 'POST' && p.startsWith('/api/chat/stream')) return '家长端 AI 对话'
  if (method === 'DELETE' && p.startsWith('/api/chat/history')) return '清空对话记忆'
  if (method === 'POST' && p.startsWith('/api/records')) return '新增照护记录'
  if (method === 'DELETE' && p.startsWith('/api/records/')) return '删除照护记录'
  if (method === 'POST' && p.startsWith('/api/babies')) return '新增宝宝档案'
  if (method === 'DELETE' && p.startsWith('/api/babies/')) return '删除宝宝档案'
  if (method === 'POST' && p.startsWith('/api/reports/generate')) return '生成照护报告'
  return `家长端操作 ${method} ${p}`
}

app.use('/real', async (req, res) => {
  const role = roleOf(req)
  const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes(req.method)
  const isAuth = req.url.startsWith('/api/auth/')
  if (isWrite && !isAuth && !can(role, 'phone.operate')) {
    const label = PERM_LABELS['phone.operate']
    await addAudit(role, label, `${req.method} ${req.url}`, 'denied', normIp(req.ip))
    pushConsoleLog('WARN', 'rbac-guard', `越权拦截 · 角色 ${role} 尝试操作家长端 ${req.method} ${req.url}`)
    tickSoon(200)
    return res.status(403).json({
      error: `当前角色「${ROLES[role].label}」没有「${label}」权限，请切换为有权限的角色后再试`,
      permission: 'phone.operate',
      role,
    })
  }

  const target = new URL(REAL_API)
  const headers = { ...req.headers }
  delete headers['x-role']
  headers.host = target.host

  const upstream = http.request(
    {
      hostname: target.hostname,
      port: target.port || 80,
      path: req.url,
      method: req.method,
      headers,
    },
    (up) => {
      res.writeHead(up.statusCode || 502, up.headers)
      up.pipe(res)
      up.on('end', () => {
        if (isWrite && !isAuth && up.statusCode && up.statusCode < 400) {
          const action = realActionLabel(req.method, req.url)
          addAudit(role, action, req.url.slice(0, 90), 'success', normIp(req.ip))
            .then(() => pushConsoleLog('INFO', 'console', `「${ROLES[role].label}」${action} · ${req.url.slice(0, 60)}`))
            .then(() => tickSoon(300))
            .catch(() => {})
        }
      })
    },
  )
  upstream.on('error', (e) => {
    pushConsoleLog('ERROR', 'api-gateway', `真实后端代理失败 ${req.method} ${req.url}：${e.message}`)
    tickSoon(200)
    if (!res.headersSent) {
      res.status(502).json({ error: `无法连接真实后端 ${REAL_API}：${e.message}` })
    } else {
      res.end()
    }
  })
  req.on('aborted', () => upstream.destroy())
  // /real 不经过 express.json，原始请求流直接透传给真实后端（含 SSE 与 DELETE 无 body 的情况）
  req.pipe(upstream)
})

// ------------------------------------------------------------------ SSE 实时事件流
app.get('/api/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  res.write('retry: 2000\n\n')
  const client = { res, role: roleOf(req) }
  clients.add(client)
  res.write(`event: hello\ndata: ${JSON.stringify({ ts: isoNow(), system: buildSystemObj() })}\n\n`)
  req.on('close', () => {
    clients.delete(client)
  })
})

setInterval(() => {
  for (const c of clients) {
    try {
      c.res.write(': ping\n\n')
    } catch {
      /* ignore */
    }
  }
}, 15000)

// ------------------------------------------------------------------ 静态资源（生产构建）
app.use(
  express.static(DIST_DIR, {
    index: false,
    setHeaders: (res) => res.setHeader('Cache-Control', 'no-store'),
  }),
)
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/real')) {
    return res.sendFile(path.join(DIST_DIR, 'index.html'), { headers: { 'Cache-Control': 'no-store' } })
  }
  next()
})

// ------------------------------------------------------------------ 启动
async function start() {
  try {
    await initOverlay()
  } catch (e) {
    dbError = e.message
    console.error('[initOverlay]', e.message)
  }
  await fetchHealth()
  await tick()
  app.listen(PORT, HOST, () => {
    const local = `http://127.0.0.1:${PORT}`
    const lan = []
    for (const list of Object.values(os.networkInterfaces())) {
      for (const ni of list || []) {
        if (ni.family === 'IPv4' && !ni.internal) lan.push(`http://${ni.address}:${PORT}`)
      }
    }
    console.log(`[super-dad-ai-console] 本机访问: ${local}`)
    if (HOST === '0.0.0.0' || HOST === '::') {
      for (const u of lan) console.log(`[super-dad-ai-console] 局域网访问: ${u}`)
    } else if (HOST !== '127.0.0.1' && HOST !== 'localhost') {
      console.log(`[super-dad-ai-console] 指定网卡访问: http://${HOST}:${PORT}`)
    }
    console.log(`[super-dad-ai-console] 真实后端: ${REAL_API} · PostgreSQL: ${REAL_DB.host}:${REAL_DB.port}/${REAL_DB.database}`)
    if (dbError) console.warn(`[super-dad-ai-console] 数据库暂不可用：${dbError}`)
  })
  setInterval(() => tick().catch(() => {}), 2500)
  setInterval(() => {
    fetchHealth()
      .then(() => {
        emitSystem()
        tickSoon(100)
      })
      .catch(() => {})
  }, 20000)
}

function emitSystem() {
  const sys = buildSystemObj()
  broadcastIfChanged('system', { ...sys, checkedAt: '' }, 'system', { system: sys })
}

process.on('SIGINT', async () => {
  console.log('\n[super-dad-ai-console] 正在关闭…')
  try {
    const { pool } = await import('./realdb.mjs')
    await pool.end()
  } catch {
    /* ignore */
  }
  process.exit(0)
})

start().catch((e) => {
  console.error('启动失败：', e)
  process.exit(1)
})
