// 真实数据层：直接读取超级奶爸AI 的 PostgreSQL（superdad 库）并生成监控快照
import pg from 'pg'
import { REAL_DB } from './config.mjs'

export const pool = new pg.Pool({
  ...REAL_DB,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 6000,
  // 会话时区固定为 Asia/Shanghai（连接启动参数，避免在 connect 回调里再发 query）
  options: '-c timezone=Asia/Shanghai',
})
pool.on('error', (err) => {
  console.warn('[pg pool]', err.message)
})

export async function q(sql, params = []) {
  const res = await pool.query(sql, params)
  return res.rows
}
export async function q1(sql, params = []) {
  const rows = await q(sql, params)
  return rows[0] || null
}

const iso = (v) => (v == null ? null : new Date(v).toISOString())
const parseMeta = (v) => {
  if (!v) return {}
  if (typeof v === 'object') return v
  try {
    return JSON.parse(v)
  } catch {
    return {}
  }
}
const slug = (s) => String(s || '').replace(/[^a-zA-Z0-9_-]/g, '')

// ------------------------------------------------------------------ 控制台覆盖表（告警处置状态 / 审计）
export async function initOverlay() {
  await q(`
    create table if not exists console_alert_states (
      alert_id   text primary key,
      status     text not null default 'open',
      actor      text,
      updated_at timestamptz not null default now()
    )`)
  await q(`
    create table if not exists console_audits (
      id         bigserial primary key,
      ts         timestamptz not null default now(),
      actor_role text not null,
      action     text not null,
      target     text,
      result     text not null default 'success',
      ip         text
    )`)
}

export async function loadAlertStates() {
  try {
    const rows = await q('select alert_id, status, actor, updated_at from console_alert_states')
    return Object.fromEntries(rows.map((r) => [r.alert_id, r]))
  } catch {
    return {}
  }
}

export async function setAlertState(alertId, status, actor) {
  await q(
    `insert into console_alert_states (alert_id, status, actor, updated_at)
     values ($1, $2, $3, now())
     on conflict (alert_id) do update set status = excluded.status, actor = excluded.actor, updated_at = now()`,
    [alertId, status, actor || 'system'],
  )
}

export async function addAuditDb(actorRole, action, target, result = 'success', ip = '127.0.0.1') {
  const row = await q1(
    `insert into console_audits (actor_role, action, target, result, ip)
     values ($1, $2, $3, $4, $5) returning id, ts, actor_role, action, target, result, ip`,
    [actorRole, action, String(target || ''), result, ip],
  )
  return {
    id: `AUD-${row.id}`,
    ts: iso(row.ts),
    actorRole: row.actor_role,
    action: row.action,
    target: row.target,
    result: row.result,
    ip: row.ip,
  }
}

export async function listAudits(limit = 120) {
  const rows = await q(
    `select id, ts, actor_role, action, target, result, ip from console_audits order by id desc limit $1`,
    [Math.max(1, Math.min(Number(limit) || 120, 300))],
  )
  return rows.map((r) => ({
    id: `AUD-${r.id}`,
    ts: iso(r.ts),
    actorRole: r.actor_role,
    action: r.action,
    target: r.target,
    result: r.result,
    ip: r.ip,
  }))
}

export async function clearOverlay() {
  await q('delete from console_alert_states')
  await q('delete from console_audits')
}

// ------------------------------------------------------------------ 用户 / 宝宝档案（按角色脱敏账号名）
const genderText = (g) => (g === 'male' ? '男宝' : '女宝')

function ageInfo(birthStr) {
  if (!birthStr) return { months: 0, text: '—' }
  const b = new Date(`${birthStr}T00:00:00+08:00`)
  const days = Math.max(0, Math.floor((Date.now() - b.getTime()) / 86400000))
  const y = Math.floor(days / 365)
  const m = Math.floor((days % 365) / 30.4375)
  const d = Math.floor(days % 30.4375)
  if (y > 0) return { months: Math.round((days / 30.4375) * 10) / 10, text: `${y} 岁 ${m} 个月` }
  if (m > 0) return { months: Math.round((days / 30.4375) * 10) / 10, text: `${m} 个月 ${d} 天` }
  return { months: Math.round((days / 30.4375) * 10) / 10, text: `${days} 天` }
}

export async function listFamilies({ canContact = true } = {}) {
  const rows = await q(`
    select b.id, b.name, b.gender, to_char(b.birth_date, 'YYYY-MM-DD') as birth_date,
           b.gestational_weeks, b.birth_weight_kg, b.created_at as baby_created_at,
           b.user_id, u.username, u.created_at as user_created_at,
           (select count(*)::int from care_records r where r.baby_id = b.id) as records_total,
           (select count(*)::int from care_records r where r.baby_id = b.id and r.occurred_at >= current_date) as records_today,
           (select count(*)::int from chat_messages m where m.baby_id = b.id) as chat_total,
           (select count(*)::int from chat_messages m where m.baby_id = b.id and m.created_at >= current_date) as chat_today,
           (select count(*)::int from vaccine_plan v where v.baby_id = b.id and v.status = 'pending') as vax_pending,
           (select count(*)::int from vaccine_plan v where v.baby_id = b.id and v.status = 'pending' and v.due_date < current_date) as vax_overdue,
           (select count(*)::int from vaccine_plan v where v.baby_id = b.id and v.status = 'done') as vax_done,
           (select count(*)::int from care_records r where r.baby_id = b.id and r.record_type = 'temperature'
              and r.temperature_c >= 38.5 and r.occurred_at > now() - interval '7 days') as fever_7d,
           greatest(
             coalesce((select max(occurred_at) from care_records where baby_id = b.id), 'epoch'::timestamptz),
             coalesce((select max(created_at) from chat_messages where baby_id = b.id), 'epoch'::timestamptz),
             b.created_at
           ) as last_active_at
    from babies b join users u on u.id = b.user_id
    order by last_active_at desc
  `)

  const items = rows.map((r) => {
    const age = ageInfo(r.birth_date)
    const last = new Date(r.last_active_at).getTime()
    const fresh = r.records_today > 0 || r.chat_today > 0 || Date.now() - last < 24 * 3600 * 1000
    const status = r.fever_7d > 0 || r.vax_overdue > 0 ? 'risk' : fresh ? 'active' : 'silent'
    const masked = r.username.length <= 2 ? `${r.username[0]}***` : `${r.username[0]}***${r.username.slice(-1)}`
    return {
      id: `BABY-${r.id}`,
      babyId: r.id,
      name: r.name,
      parentName: canContact ? r.username : masked,
      accountMasked: !canContact,
      gender: r.gender,
      genderText: genderText(r.gender),
      birthDate: r.birth_date,
      ageMonths: age.months,
      ageText: age.text,
      gestationalWeeks: r.gestational_weeks,
      birthWeightKg: r.birth_weight_kg != null ? Number(r.birth_weight_kg) : null,
      recordsTotal: r.records_total,
      recordsToday: r.records_today,
      chatTotal: r.chat_total,
      chatToday: r.chat_today,
      vaccinePending: r.vax_pending,
      vaccineOverdue: r.vax_overdue,
      vaccineDone: r.vax_done,
      fever7d: r.fever_7d,
      status,
      lastActiveAt: iso(r.last_active_at),
      createdAt: iso(r.baby_created_at),
    }
  })
  const accounts = await q('select id, username, created_at from users order by id')
  return {
    canContact,
    accounts: accounts.length,
    totalBabies: items.length,
    items,
  }
}

// ------------------------------------------------------------------ 快照构建
const INTENT_META = [
  ['care_record', '照护记录', '#2563EB'],
  ['growth', '生长评估', '#0EA5E9'],
  ['analysis', '数据分析', '#8B5CF6'],
  ['vaccine', '疫苗', '#F59E0B'],
  ['knowledge', '育儿知识', '#10B981'],
  ['chitchat', '闲聊', '#94A3B8'],
  ['fallback', '待澄清', '#F43F5E'],
]
const INTENT_LABEL = Object.fromEntries(INTENT_META.map(([k, l]) => [k, l]))
const TOOL_LABEL = {
  get_baby_profile: '读宝宝档案',
  query_care_records: '查询照护记录',
  create_care_record: '写入照护记录',
  aggregate_care_metrics: '聚合照护指标',
  compute_growth_percentile: '计算生长百分位',
  get_vaccine_schedule: '查询疫苗计划',
  complete_vaccine: '登记疫苗接种',
  search_parenting_kb: '检索育儿知识库',
  generate_report: '生成照护报告',
}
const RECORD_TYPE_LABEL = {
  feeding: '喂养',
  sleep: '睡眠',
  temperature: '体温',
  growth: '生长',
  diaper: '大小便',
  vaccine: '疫苗',
  other: '其他',
}
const SOURCE_LABEL = { bert: 'BERT ONNX', llm: 'LLM 分类', rule: '规则兜底', none: '未知' }

function seriesSql(unit) {
  const isHour = unit === 'hour'
  const buckets = isHour
    ? `select generate_series(date_trunc('hour', now()) - interval '23 hours', date_trunc('hour', now()), interval '1 hour') as b`
    : `select generate_series(current_date - interval '${unit === 'd7' ? 6 : 29} days', current_date, interval '1 day') as b`
  const label = isHour ? `to_char(b, 'HH24:00')` : `to_char(b, 'MM-DD')`
  const end = isHour ? `b + interval '1 hour'` : `b + interval '1 day'`
  return `
    with buckets as (${buckets})
    select ${label} as label,
      (select count(*)::int from care_records r where r.occurred_at >= b and r.occurred_at < ${end}) as records,
      (select count(*)::int from chat_messages m where m.role = 'user' and m.created_at >= b and m.created_at < ${end}) as sessions,
      (select count(distinct b2.id)::int from babies b2
        where exists (select 1 from care_records r where r.baby_id = b2.id and r.occurred_at >= b and r.occurred_at < ${end})
           or exists (select 1 from chat_messages m where m.baby_id = b2.id and m.created_at >= b and m.created_at < ${end})) as active
    from buckets order by b
  `
}

function toSeries(rows) {
  return {
    labels: rows.map((r) => r.label),
    records: rows.map((r) => r.records),
    sessions: rows.map((r) => r.sessions),
    active: rows.map((r) => r.active),
  }
}

function buildLogs({ recordRows, chatRows, reportRows, vaccineRows, extraLogs }) {
  const logs = []
  for (const r of recordRows) {
    let detail = r.food_desc || ''
    if (r.record_type === 'feeding') detail = r.amount_ml != null ? `${Number(r.amount_ml)}ml${r.food_desc ? ' · ' + r.food_desc : ''}` : detail
    else if (r.record_type === 'sleep') detail = `${r.duration_min ?? 0} 分钟${r.wake_count ? ` · 夜醒 ${r.wake_count} 次` : ''}`
    else if (r.record_type === 'temperature') detail = `${Number(r.temperature_c ?? 0).toFixed(1)}℃`
    else if (r.record_type === 'growth') detail = `身高 ${r.height_cm ?? '—'}cm · 体重 ${r.weight_kg ?? '—'}kg`
    else if (r.record_type === 'diaper') detail = r.stool_type || ''
    else detail = r.note || ''
    const temp = Number(r.temperature_c || 0)
    const hot = r.record_type === 'temperature' && temp >= 38.5
    const warm = r.record_type === 'temperature' && temp >= 37.5 && temp < 38.5
    logs.push({
      id: `db-care-${r.id}`,
      ts: iso(r.occurred_at),
      level: hot ? 'WARN' : warm ? 'WARN' : 'INFO',
      source: 'care-record',
      message: hot
        ? `体温 ${temp.toFixed(1)}℃ 超过 38.5℃ 阈值 · ${r.baby_name} · 风险规则已生成预警`
        : warm
          ? `体温偏高 ${temp.toFixed(1)}℃ · ${r.baby_name} · 建议持续观察`
          : `${RECORD_TYPE_LABEL[r.record_type] || r.record_type}记录 · ${r.baby_name}${detail ? ' · ' + detail : ''}`,
      traceId: `rec_${r.id}`,
    })
  }
  for (const m of chatRows) {
    const meta = parseMeta(m.meta)
    const trace = Array.isArray(meta.trace) ? meta.trace : []
    const tools = []
    for (const t of trace) {
      if (t && t.node === 'execute' && Array.isArray(t.steps)) for (const s of t.steps) if (s?.tool) tools.push(s.tool)
    }
    if (m.role === 'user') {
      logs.push({
        id: `db-msg-${m.id}`,
        ts: iso(m.created_at),
        level: 'DEBUG',
        source: 'phone-chat',
        message: `家长端提问：${String(m.content || '').slice(0, 72)}`,
        traceId: `msg_${m.id}`,
      })
    } else {
      const intent = meta.intent || 'unknown'
      logs.push({
        id: `db-msg-${m.id}`,
        ts: iso(m.created_at),
        level: intent === 'fallback' ? 'WARN' : 'INFO',
        source: 'agent-orchestrator',
        message:
          `Agent 编排完成 · intent=${intent} · source=${meta.intent_source || '-'} · domain=${meta.domain || '-'}` +
          ` · tools=[${tools.join(', ') || '-'}]${meta.awaiting_confirm ? ' · 确认门挂起' : ''}`,
        traceId: `msg_${m.id}`,
      })
    }
  }
  for (const r of reportRows) {
    logs.push({
      id: `db-report-${r.id}`,
      ts: iso(r.created_at),
      level: 'INFO',
      source: 'report-engine',
      message: `报告生成完成 · ${r.report_type === 'weekly' ? '周报' : '日报'} #${r.id} · ${r.baby_name} · ${r.period_start} ~ ${r.period_end}`,
      traceId: `rpt_${r.id}`,
    })
  }
  for (const v of vaccineRows) {
    logs.push({
      id: `db-vax-${v.id}`,
      ts: iso(v.completed_at),
      level: 'INFO',
      source: 'vaccine-plan',
      message: `疫苗接种登记完成 · ${v.baby_name} · ${v.name} 第${v.dose_no}剂`,
      traceId: `vax_${v.id}`,
    })
  }
  for (const l of extraLogs || []) logs.push(l)
  logs.sort((a, b) => new Date(a.ts) - new Date(b.ts))
  return logs.slice(-160)
}

export const ACTIVITY_META = {
  activeBabies: { label: '今日活跃宝宝', unit: '位', tone: 'good-up' },
  recordsToday: { label: '今日照护记录', unit: '条', tone: 'good-up' },
  chatToday: { label: '今日 AI 对话消息', unit: '条', tone: 'good-up' },
  milkToday: { label: '今日奶量', unit: 'ml', tone: 'good-up', decimals: 0 },
  pendingConfirms: { label: '待确认动作', unit: '项', tone: 'neutral' },
  vaccineDone: { label: '已接种疫苗', unit: '剂', tone: 'good-up' },
  reportsTotal: { label: '累计报告', unit: '份', tone: 'good-up' },
  vaccineOverdue: { label: '疫苗逾期', unit: '剂', tone: 'bad-up' },
  kbDocs: { label: '知识库文档', unit: '篇', tone: 'good-up' },
  openAlerts: { label: '待处理告警', unit: '条', tone: 'bad-up' },
  guardTotal: { label: '确认门拦截', unit: '次', tone: 'good-up' },
}

/**
 * 读取真实 PostgreSQL 生成监控快照。
 * babyStates / health 由 index.mjs 通过真实后端 HTTP 获取后传入。
 */
export async function buildSnapshot({ babyStates = {}, health = null, extraLogs = [] } = {}) {
  const [
    kpi,
    s24,
    s7,
    s30,
    intentRows,
    sourceRows,
    metaRows,
    feverRows,
    overdueRows,
    fallbackRows,
    reportRows,
    awaitMsgs,
    recordLogRows,
    chatLogRows,
    vaccineDoneRows,
    alertStates,
  ] = await Promise.all([
    q1(`
      select
        (select count(*)::int from babies) as babies_total,
        (select count(*)::int from users) as users_total,
        (select count(distinct b.id)::int from babies b
          where exists (select 1 from care_records r where r.baby_id = b.id and r.occurred_at >= current_date)
             or exists (select 1 from chat_messages m where m.baby_id = b.id and m.created_at >= current_date)) as active_babies,
        (select count(*)::int from care_records where occurred_at >= current_date) as records_today,
        (select count(*)::int from care_records) as records_total,
        (select coalesce(sum(amount_ml), 0)::float from care_records where occurred_at >= current_date and record_type = 'feeding') as milk_today,
        (select count(*)::int from chat_messages where created_at >= current_date) as chat_today,
        (select count(*)::int from chat_messages where role = 'assistant') as ai_total,
        (select count(*)::int from chat_messages where role = 'assistant' and created_at >= current_date) as ai_today,
        (select count(*)::int from pending_actions) as guard_legacy,
        (select count(*)::int from vaccine_plan where status = 'done') as vaccine_done,
        (select count(*)::int from vaccine_plan) as vaccine_total,
        (select count(*)::int from vaccine_plan where status = 'pending' and due_date < current_date) as vaccine_overdue,
        (select count(*)::int from kb_docs) as kb_docs,
        (select count(*)::int from daily_reports) as reports_total
    `),
    q(seriesSql('hour')),
    q(seriesSql('d7')),
    q(seriesSql('d30')),
    q(`select meta->>'intent' as key, count(*)::int as count
         from chat_messages where role = 'assistant' and meta ? 'intent' group by 1`),
    q(`select coalesce(meta->>'intent_source', 'none') as key, count(*)::int as count
         from chat_messages where role = 'assistant' group by 1`),
    q(`select m.id, m.baby_id, b.name as baby_name, m.meta, m.content, m.created_at
         from chat_messages m join babies b on b.id = m.baby_id
         where m.role = 'assistant' order by m.id desc limit 400`),
    q(`select r.id, r.baby_id, b.name as baby_name, r.temperature_c, r.occurred_at
         from care_records r join babies b on b.id = r.baby_id
         where r.record_type = 'temperature' and r.temperature_c >= 37.5
           and r.occurred_at > now() - interval '7 days'
         order by r.occurred_at desc limit 12`),
    q(`select v.baby_id, b.name as baby_name, count(*)::int as n,
              to_char(min(v.due_date), 'YYYY-MM-DD') as earliest,
              (current_date - min(v.due_date))::int as max_days
         from vaccine_plan v join babies b on b.id = v.baby_id
         where v.status = 'pending' and v.due_date < current_date
         group by v.baby_id, b.name order by max_days desc`),
    q(`select m.id, m.baby_id, b.name as baby_name, m.content, m.created_at
         from chat_messages m join babies b on b.id = m.baby_id
         where m.role = 'assistant' and meta->>'intent' = 'fallback'
           and m.created_at > now() - interval '24 hours'
         order by m.id desc limit 3`),
    q(`select r.id, r.baby_id, b.name as baby_name, r.report_type, r.status,
              to_char(r.period_start, 'YYYY-MM-DD') as period_start,
              to_char(r.period_end, 'YYYY-MM-DD') as period_end,
              (current_date - r.period_start)::int as days_ago,
              r.content, r.created_at
         from daily_reports r join babies b on b.id = r.baby_id
         order by r.created_at desc, r.id desc limit 30`),
    q(`select m.id, m.baby_id, b.name as baby_name, m.meta, m.content, m.created_at
         from chat_messages m join babies b on b.id = m.baby_id
         where m.role = 'assistant' and meta->>'awaiting_confirm' = 'true'
         order by m.id desc limit 10`),
    q(`select r.id, r.baby_id, b.name as baby_name, r.record_type, r.occurred_at, r.amount_ml, r.food_desc,
              r.duration_min, r.wake_count, r.temperature_c, r.height_cm, r.weight_kg, r.head_cm, r.stool_type, r.note
         from care_records r join babies b on b.id = r.baby_id
         order by r.occurred_at desc, r.id desc limit 30`),
    q(`select m.id, m.baby_id, b.name as baby_name, m.role, m.content, m.meta, m.created_at
         from chat_messages m join babies b on b.id = m.baby_id
         order by m.id desc limit 36`),
    q(`select v.id, b.name as baby_name, v.name, v.dose_no, v.completed_at
         from vaccine_plan v join babies b on b.id = v.baby_id
         where v.status = 'done' and v.completed_at is not null
         order by v.completed_at desc limit 8`),
    loadAlertStates(),
  ])

  // ---------- 意图分布 / 来源 / 工具 / 节点
  const intentRowsClean = intentRows.filter((r) => r.key != null && String(r.key).trim() !== '')
  const intentMap = Object.fromEntries(intentRowsClean.map((r) => [r.key, r.count]))
  const intents = INTENT_META.filter(([k]) => intentMap[k] > 0).map(([key, name, color]) => ({
    key, name, color, count: intentMap[key],
  }))
  for (const r of intentRowsClean) {
    if (!INTENT_META.some(([k]) => k === r.key)) {
      intents.push({ key: r.key, name: INTENT_LABEL[r.key] || r.key || '未知', color: '#CBD5E1', count: r.count })
    }
  }

  const sourceMap = Object.fromEntries(sourceRows.map((r) => [r.key, r.count]))
  const totalAi = Math.max(1, kpi.ai_total)
  const intentSources = ['bert', 'llm', 'rule', 'none']
    .filter((k) => sourceMap[k] > 0)
    .map((k) => ({ key: k, label: SOURCE_LABEL[k] || k, count: sourceMap[k], pct: Math.round((sourceMap[k] / totalAi) * 1000) / 10 }))

  const toolCounts = {}
  const nodeCounts = { classify: 0, precheck: 0, plan: 0, execute: 0, reflect: 0, confirm: 0, respond: 0 }
  let awaitingMsgs = 0
  const traces = []
  for (const m of metaRows) {
    const meta = parseMeta(m.meta)
    const trace = Array.isArray(meta.trace) ? meta.trace : []
    const tools = []
    for (const t of trace) {
      if (!t || !t.node) continue
      nodeCounts[t.node] = (nodeCounts[t.node] || 0) + 1
      if (t.node === 'execute' && Array.isArray(t.steps)) {
        for (const s of t.steps) if (s?.tool) tools.push(s.tool)
      }
    }
    for (const tool of tools) toolCounts[tool] = (toolCounts[tool] || 0) + 1
    if (meta.awaiting_confirm) awaitingMsgs += 1
    if (traces.length < 12) {
      traces.push({
        id: `TR-${m.id}`,
        ts: iso(m.created_at),
        thread: `1:${m.baby_id}`,
        babyName: m.baby_name,
        intent: meta.intent || 'unknown',
        intentLabel: INTENT_LABEL[meta.intent] || meta.intent || '未知',
        intentSource: meta.intent_source || 'none',
        domain: meta.domain || '—',
        tools,
        nodes: trace.map((t) => t.node),
        steps: tools.length,
        followup: !!meta.followup,
        awaitingConfirm: !!meta.awaiting_confirm,
        reply: String(m.content || '').replace(/\s+/g, ' ').slice(0, 100),
        status: 'success',
      })
    }
  }
  const toolTop = Object.entries(toolCounts)
    .map(([name, count]) => ({ name, label: TOOL_LABEL[name] || name, count }))
    .sort((a, b) => b.count - a.count)
  const toolCalls = Object.values(toolCounts).reduce((a, b) => a + b, 0)

  let checkpointThreads = 0
  try {
    const row = await q1('select count(distinct thread_id)::int as n from checkpoints')
    checkpointThreads = row?.n || 0
  } catch {
    checkpointThreads = 0
  }

  // ---------- 待确认动作（来自真实后端 /api/chat/state）
  const waitingBabies = Object.entries(babyStates).filter(([, st]) => st?.waiting)
  const pendingConfirms = waitingBabies.length
  const guardTotal = kpi.guard_legacy + awaitingMsgs

  // ---------- 告警（由真实业务数据与系统健康派生，处置状态持久化在 console_alert_states）
  const alerts = []
  for (const f of feverRows) {
    const temp = Number(f.temperature_c || 0)
    const critical = temp >= 38.5
    alerts.push({
      id: `FEV-${f.id}`,
      level: critical ? 'critical' : 'warning',
      source: '风险引擎',
      babyName: f.baby_name,
      title: `${f.baby_name}体温 ${temp.toFixed(1)}℃ · ${critical ? '高热预警' : '体温偏高'}`,
      detail: `care_records #${f.id} · 发生于 ${new Date(f.occurred_at).toLocaleString('zh-CN', { hour12: false })}`,
      status: 'open',
      createdAt: iso(f.occurred_at),
      updatedAt: iso(f.occurred_at),
    })
  }
  for (const o of overdueRows) {
    const createdAt = new Date(`${o.earliest}T09:00:00+08:00`).toISOString()
    alerts.push({
      id: `VAX-B${o.baby_id}`,
      level: 'warning',
      source: '疫苗规则',
      babyName: o.baby_name,
      title: `${o.baby_name} · ${o.n} 剂疫苗待补种`,
      detail: `最早应种日期 ${o.earliest}，已逾期 ${o.max_days} 天，来自 vaccine_plan`,
      status: 'open',
      createdAt,
      updatedAt: createdAt,
    })
  }
  for (const [babyId, st] of waitingBabies) {
    const babyIdNum = Number(babyId)
    const babyName = st.babyName || `宝宝 #${babyId}`
    const pendingObj = st.pending || {}
    const args = pendingObj.args || {}
    const actionLabel = pendingObj.tool === 'complete_vaccine' ? '登记疫苗接种' : pendingObj.tool || '写操作'
    const target = args.vaccine_name ? `「${args.vaccine_name}」第 ${args.dose_no ?? '?'} 剂` : ''
    const msg = pendingObj.message || `写操作已通过 interrupt 挂起在 checkpoint，确认后才会写入数据库`
    const base = awaitMsgs.find((m) => m.baby_id === babyIdNum) || metaRows.find((m) => m.baby_id === babyIdNum && parseMeta(m.meta).awaiting_confirm)
    const createdAt = base ? iso(base.created_at) : iso(new Date())
    alerts.push({
      id: `PND-${base?.id ?? `B${babyIdNum}`}`,
      level: 'warning',
      source: '确认门 · checkpoint',
      babyName,
      title: `${babyName} · ${actionLabel}待家长确认`,
      detail: `${target}${msg}`,
      status: 'open',
      createdAt,
      updatedAt: createdAt,
    })
  }
  for (const fb of fallbackRows) {
    alerts.push({
      id: `CLR-${fb.id}`,
      level: 'info',
      source: '意图路由',
      babyName: fb.baby_name,
      title: `${fb.baby_name} · 一句诉求待澄清`,
      detail: `意图识别为 fallback：${String(fb.content || '').slice(0, 60)}`,
      status: 'open',
      createdAt: iso(fb.created_at),
      updatedAt: iso(fb.created_at),
    })
  }
  // 系统健康告警
  if (health) {
    const checkedAt = health.checkedAt || new Date().toISOString()
    if (!health.api?.ok) {
      alerts.push({
        id: 'SYS-API', level: 'critical', source: '系统监控', babyName: '',
        title: '真实后端服务不可达',
        detail: `无法连接 ${health.api?.url || ''}，请启动 super-dad-ai 后端（run.py 8001）`,
        status: 'open', createdAt: checkedAt, updatedAt: checkedAt,
      })
    } else {
      if (!health.db?.ok) {
        alerts.push({
          id: 'SYS-DB', level: 'critical', source: '系统监控', babyName: '',
          title: 'PostgreSQL 连接异常',
          detail: health.db?.error || '真实后端报告数据库不可用',
          status: 'open', createdAt: checkedAt, updatedAt: checkedAt,
        })
      }
      if (!health.llm?.ok) {
        alerts.push({
          id: 'SYS-LLM', level: 'warning', source: '系统监控', babyName: '',
          title: 'LLM 服务不可用',
          detail: `${health.llm?.provider || ''} ${health.llm?.model || ''} 健康检查失败`,
          status: 'open', createdAt: checkedAt, updatedAt: checkedAt,
        })
      }
      if (!health.rag?.ok) {
        alerts.push({
          id: 'SYS-RAG', level: 'warning', source: '系统监控', babyName: '',
          title: 'RAG 检索服务降级',
          detail: 'Milvus 不可用，知识问答将回退到 Postgres 关键词检索',
          status: 'open', createdAt: checkedAt, updatedAt: checkedAt,
        })
      }
    }
  }
  // 合并处置状态
  for (const a of alerts) {
    const st = alertStates[a.id]
    if (st && st.status && st.status !== 'open') {
      a.status = st.status
      a.updatedAt = iso(st.updated_at)
      a.actionBy = st.actor || null
    }
  }
  alerts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  const openAlerts = alerts.filter((a) => a.status === 'open').length

  // ---------- 任务（真实报告生成记录 + 确认门会话）
  const tasks = []
  for (const r of reportRows) {
    tasks.push({
      id: `RPT-${r.id}`,
      kind: 'report',
      type: r.report_type === 'weekly' ? '周报生成' : '日报生成',
      babyName: r.baby_name,
      babyId: r.baby_id,
      reportType: r.report_type,
      daysAgo: Math.max(0, r.days_ago || 0),
      status: r.status === 'done' ? 'success' : 'failed',
      progress: r.status === 'done' ? 100 : 40,
      durationMs: null,
      createdAt: iso(r.created_at),
      finishedAt: iso(r.created_at),
      note: `统计周期 ${r.period_start} ~ ${r.period_end}`,
      snippet: String(r.content || '').replace(/\s+/g, ' ').slice(0, 80),
      canRetry: true,
      error: r.status !== 'done' ? '报告生成未完成' : null,
    })
  }
  const awaitSeen = new Set()
  for (const m of awaitMsgs) {
    const st = babyStates[m.baby_id] || babyStates[String(m.baby_id)]
    // 只有该宝宝最新一条 awaiting_confirm 消息对应仍挂起的 interrupt，历史消息视为已消费
    const waiting = !!st?.waiting && !awaitSeen.has(m.baby_id)
    if (st?.waiting) awaitSeen.add(m.baby_id)
    const meta = parseMeta(m.meta)
    const trace = Array.isArray(meta.trace) ? meta.trace : []
    const tools = []
    for (const t of trace) {
      if (t?.node === 'execute' && Array.isArray(t.steps)) for (const s of t.steps) if (s?.tool) tools.push(s.tool)
    }
    tasks.push({
      id: `CFM-${m.id}`,
      kind: 'confirm',
      type: '人工确认门',
      babyName: m.baby_name,
      babyId: m.baby_id,
      status: waiting ? 'running' : 'success',
      progress: waiting ? 60 : 100,
      durationMs: null,
      createdAt: iso(m.created_at),
      finishedAt: waiting ? null : iso(new Date()),
      note: waiting
        ? '写操作已挂起在 checkpoint（LangGraph interrupt），等待家长在对话中确认或取消'
        : 'checkpoint 线程已恢复，挂起动作已消费',
      snippet: `工具：${tools.join(', ') || 'complete_vaccine'} · 回复：${String(m.content || '').slice(0, 50)}`,
      canRetry: false,
    })
  }
  tasks.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))

  // ---------- 日志事件流
  const logs = buildLogs({
    recordRows: recordLogRows,
    chatRows: chatLogRows,
    reportRows: reportRows.map((r) => ({ id: r.id, baby_name: r.baby_name, report_type: r.report_type, period_start: r.period_start, period_end: r.period_end, created_at: r.created_at })),
    vaccineRows: vaccineDoneRows,
    extraLogs,
  })

  // ---------- KPI
  const yRec = s7[s7.length - 2]?.records ?? 0
  const yAct = s7[s7.length - 2]?.active ?? 0
  const ySes = s7[s7.length - 2]?.sessions ?? 0
  const cmp = (today, yest) => {
    const d = today - yest
    return { text: `${d >= 0 ? '+' : ''}${d} 较昨日`, trend: d >= 0 ? 'up' : 'down' }
  }
  const vaccineRate = kpi.vaccine_total ? Math.round((kpi.vaccine_done / kpi.vaccine_total) * 1000) / 10 : 0
  const kpis = {
    activeBabies: {
      key: 'activeBabies', label: '今日活跃宝宝', icon: 'baby',
      value: kpi.active_babies, display: String(kpi.active_babies), unit: '位',
      ...cmp(kpi.active_babies, yAct), tone: 'good',
      hint: `共 ${kpi.babies_total} 份宝宝档案 · ${kpi.users_total} 个账号`,
      spark: toSeries(s24).active,
    },
    recordsToday: {
      key: 'recordsToday', label: '今日照护记录', icon: 'records',
      value: kpi.records_today, display: String(kpi.records_today), unit: '条',
      ...cmp(kpi.records_today, yRec), tone: 'good',
      hint: `累计 ${kpi.records_total} 条 · 奶量 ${Math.round(kpi.milk_today)}ml`,
      spark: toSeries(s24).records,
    },
    aiSessions: {
      key: 'aiSessions', label: '今日 AI 对话', icon: 'bot',
      value: kpi.chat_today, display: String(kpi.chat_today), unit: '条',
      ...cmp(kpi.chat_today, ySes), tone: 'good',
      hint: `今日回复 ${kpi.ai_today} 轮 · 累计 ${kpi.ai_total} 轮`,
      spark: toSeries(s24).sessions,
    },
    vaccineRate: {
      key: 'vaccineRate', label: '疫苗完成率', icon: 'shield',
      value: vaccineRate, display: vaccineRate.toFixed(1), unit: '%',
      change: `${kpi.vaccine_overdue} 剂逾期`, trend: 'flat',
      tone: kpi.vaccine_overdue > 0 ? 'bad' : 'good',
      hint: `${kpi.vaccine_done} / ${kpi.vaccine_total} 剂已完成`,
      spark: null,
    },
    pendingConfirms: {
      key: 'pendingConfirms', label: '待确认动作', icon: 'usercheck',
      value: pendingConfirms, display: String(pendingConfirms), unit: '项',
      change: `${guardTotal} 次累计拦截`, trend: 'flat',
      tone: pendingConfirms > 0 ? 'bad' : 'good',
      hint: pendingConfirms > 0 ? '挂起在 checkpoint，等待家长确认' : '无挂起，确认门处于待命状态',
      spark: null,
    },
    openAlerts: {
      key: 'openAlerts', label: '待处理告警', icon: 'alert',
      value: openAlerts, display: String(openAlerts), unit: '条',
      change: `${alerts.filter((a) => a.status === 'open' && a.level === 'critical').length} 条严重`,
      trend: 'flat',
      tone: openAlerts > 0 ? 'bad' : 'good',
      hint: `共 ${alerts.length} 条 · 基于真实业务规则实时派生`,
      spark: null,
    },
  }

  const series = { '24h': toSeries(s24), '7d': toSeries(s7), '30d': toSeries(s30) }

  const agent = {
    turnsTotal: kpi.ai_total,
    turnsToday: kpi.ai_today,
    intentSources,
    bertRate: sourceMap.bert ? Math.round((sourceMap.bert / totalAi) * 1000) / 10 : 0,
    toolCalls,
    toolTop,
    nodeCounts: Object.entries(nodeCounts).map(([name, count]) => ({ name, count })),
    confirmTotal: guardTotal,
    pendingConfirms,
    kbDocs: kpi.kb_docs,
    checkpointThreads,
    traces,
  }

  const metrics = {
    activeBabies: kpi.active_babies,
    recordsToday: kpi.records_today,
    chatToday: kpi.chat_today,
    milkToday: Math.round(kpi.milk_today * 10) / 10,
    pendingConfirms,
    vaccineDone: kpi.vaccine_done,
    reportsTotal: kpi.reports_total,
    vaccineOverdue: kpi.vaccine_overdue,
    kbDocs: kpi.kb_docs,
    openAlerts,
    guardTotal,
  }

  return { kpis, series, intents, agent, alerts, tasks, logs, metrics }
}

// ------------------------------------------------------------------ 数据与知识库概览
export async function getDbOverview() {
  const tableLabels = {
    users: '账号',
    babies: '宝宝档案',
    care_records: '照护记录',
    vaccine_catalog: '疫苗目录',
    vaccine_plan: '疫苗计划',
    daily_reports: '日报周报',
    chat_messages: '对话消息',
    pending_actions: '历史确认动作',
    kb_docs: '知识库文档',
    console_audits: '审计日志',
    console_alert_states: '告警处置状态',
  }
  const names = Object.keys(tableLabels)
  const rows = await q(
    names.map((n) => `select '${n}' as name, count(*)::int as rows from ${n}`).join(' union all '),
  )
  const rowMap = Object.fromEntries(rows.map((r) => [r.name, r.rows]))
  const tables = names.map((name) => ({
    name,
    label: tableLabels[name],
    rows: rowMap[name] ?? 0,
    overlay: name.startsWith('console_'),
  }))
  let dbSize = 0
  try {
    const sz = await q1('select pg_database_size(current_database())::bigint as bytes')
    dbSize = Number(sz?.bytes || 0)
  } catch {
    dbSize = 0
  }
  const kbDocs = await q(
    `select id, title, section_path, topic, age_min_month, age_max_month, length(content) as chars
       from kb_docs order by id limit 60`,
  )
  return {
    tables,
    dbSizeBytes: dbSize,
    dbName: REAL_DB.database,
    dbHost: `${REAL_DB.host}:${REAL_DB.port}`,
    kbDocs: kbDocs.map((d) => ({ ...d })),
  }
}
