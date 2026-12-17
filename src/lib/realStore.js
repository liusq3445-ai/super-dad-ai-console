// 家长端「真实应用」状态与操作：全部经 /real 代理打到真实 FastAPI 后端（Postgres + Milvus + DeepSeek）
import { reactive } from 'vue'
import { store, toast, openConfirm } from './store'
import { can, roleMeta } from './roles'

const DEMO_USER = import.meta.env.VITE_REAL_USER || 'demo'
// 不在源码里写死口令：由项目根 .env 的 VITE_REAL_PASS 提供（见 .env.example）
const DEMO_PASS = import.meta.env.VITE_REAL_PASS || ''

export const INTENT_LABELS = {
  care_record: '照护记录',
  growth: '生长评估',
  analysis: '数据分析',
  vaccine: '疫苗',
  knowledge: '育儿知识',
  chitchat: '闲聊',
  fallback: '待澄清',
}
export const TOOL_LABELS = {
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
export const SOURCE_LABELS = { bert: 'BERT', 'bert+ctx': 'BERT·承接上轮', llm: 'LLM', 'llm+ctx': 'LLM·承接上轮', rule: '规则', 'rule+ctx': '规则·承接上轮', none: '—' }
export const RECORD_TYPES = {
  feeding: { label: '喂养', color: 'sky' },
  sleep: { label: '睡眠', color: 'violet' },
  temperature: { label: '体温', color: 'rose' },
  growth: { label: '生长', color: 'emerald' },
  diaper: { label: '大小便', color: 'amber' },
  vaccine: { label: '疫苗', color: 'teal' },
  other: { label: '其他', color: 'slate' },
}

export const real = reactive({
  ready: false,
  connecting: false,
  error: '',
  token: '',
  user: null,
  babies: [],
  babyId: null,
  baby: null,
  tab: 'home', // home | chat | records | vaccines | reports
  today: null,
  records: [],
  vaccines: { items: [], pending: 0 },
  reports: [],
  messages: [],
  state: { waiting: false, pending: {}, messages: 0 },
  chat: { sending: false, liveTrace: [], error: '', input: '' },
  loading: { data: false, reports: false, reportGen: '', history: false },
  sheet: null, // 'babies' | 'addBaby' | 'addRecord'
  filter: 'all',
})

function canOperate() {
  if (can(store.role, 'phone.operate')) return true
  const label = roleMeta(store.role).label
  toast(`当前角色「${label}」为只读视角，没有「操作家长端」权限`, 'error', 3600)
  return false
}

function errText(err) {
  const d = err?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d)) return d.map((x) => x.msg || JSON.stringify(x)).join('；')
  if (d && typeof d === 'object') return d.message || JSON.stringify(d)
  return err?.message || '请求失败'
}

async function ensureToken(force = false) {
  if (real.token && !force) return real.token
  const res = await fetch('/real/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Role': store.role },
    body: JSON.stringify({ username: DEMO_USER, password: DEMO_PASS }),
  })
  if (!res.ok) {
    let msg = `真实后端登录失败（HTTP ${res.status}）`
    try {
      const j = await res.json()
      msg = errText(j)
    } catch {
      /* ignore */
    }
    throw new Error(msg)
  }
  const data = await res.json()
  real.token = data.token
  real.user = data.user
  return real.token
}

export async function realFetch(path, { method = 'GET', body, auth = true, raw = false } = {}) {
  if (!real.ready && auth) await ensureToken()
  const token = auth ? await ensureToken() : ''
  const doFetch = () =>
    fetch(`/real${path}`, {
      method,
      headers: {
        'X-Role': store.role,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  let res
  try {
    res = await doFetch()
  } catch (e) {
    throw new Error(`无法连接真实后端（${e.message || '网络异常'}），请确认 8001 已启动`)
  }
  if (res.status === 401 && auth) {
    real.token = ''
    await ensureToken(true)
    res = await doFetch()
  }
  if (!res.ok) {
    let j = {}
    try {
      j = await res.json()
    } catch {
      /* ignore */
    }
    const e = new Error(errText(j) || `请求失败（HTTP ${res.status}）`)
    e.status = res.status
    throw e
  }
  if (raw) return res
  const ct = res.headers.get('content-type') || ''
  return ct.includes('json') ? res.json() : res.text()
}

// ------------------------------------------------------------------ 初始化与宝宝切换
export function computeBaby() {
  const b = real.babies.find((x) => x.id === real.babyId) || real.babies[0] || null
  real.baby = b
  return b
}

export async function loadBabies() {
  const list = await realFetch('/api/babies')
  real.babies = Array.isArray(list) ? list : []
  return real.babies
}

function ageTextOf(b) {
  if (!b) return ''
  const months = Number(b.age_months || 0)
  if (months >= 24) return `${Math.floor(months / 12)} 岁 ${Math.round(months % 12)} 个月`
  if (months >= 1) return `${Math.floor(months)} 个月 ${Math.round((months % 1) * 30)} 天`
  return `${Math.max(1, Math.round(months * 30))} 天`
}
export function babyAge(b) {
  return ageTextOf(b)
}
export function babyGender(b) {
  return b?.gender === 'male' ? '男宝' : '女宝'
}

export async function loadToday() {
  if (!real.babyId) return
  try {
    real.today = await realFetch(`/api/records/today?baby_id=${real.babyId}`)
  } catch {
    real.today = null
  }
}

export async function loadRecords() {
  if (!real.babyId) return
  try {
    const d = await realFetch(`/api/records?baby_id=${real.babyId}&days=7&limit=120`)
    real.records = d.items || []
  } catch {
    real.records = []
  }
}

export async function loadVaccines() {
  if (!real.babyId) return
  try {
    const d = await realFetch(`/api/babies/${real.babyId}/vaccines`)
    real.vaccines = { items: d.items || [], pending: d.pending || 0 }
  } catch {
    real.vaccines = { items: [], pending: 0 }
  }
}

export async function loadReports() {
  if (!real.babyId) return
  try {
    real.loading.reports = true
    const d = await realFetch(`/api/reports?baby_id=${real.babyId}&limit=10`)
    real.reports = Array.isArray(d) ? d : []
  } catch {
    real.reports = []
  } finally {
    real.loading.reports = false
  }
}

export async function loadState() {
  if (!real.babyId) return
  try {
    const d = await realFetch(`/api/chat/state?baby_id=${real.babyId}`)
    real.state = { waiting: !!d.waiting, pending: d.pending || {}, messages: d.messages || 0 }
  } catch {
    real.state = { waiting: false, pending: {}, messages: 0 }
  }
}

export async function loadHistory() {
  if (!real.babyId) return
  try {
    real.loading.history = true
    const d = await realFetch(`/api/chat/history?baby_id=${real.babyId}&limit=40`)
    real.messages = (Array.isArray(d) ? d : []).map((m, i) => ({
      id: `h-${i}-${m.at || ''}`,
      role: m.role,
      content: m.content,
      meta: m.meta || {},
      at: m.at,
    }))
  } catch {
    real.messages = []
  } finally {
    real.loading.history = false
  }
}

export async function refreshAll() {
  if (!real.babyId) return
  real.loading.data = true
  try {
    await Promise.all([loadState(), loadHistory(), loadToday(), loadRecords(), loadVaccines(), loadReports()])
  } finally {
    real.loading.data = false
  }
}

export async function switchBaby(id, { silent = false } = {}) {
  real.babyId = id
  computeBaby()
  try {
    localStorage.setItem('sdc_real_baby', String(id))
  } catch {
    /* ignore */
  }
  real.chat.liveTrace = []
  real.chat.error = ''
  await refreshAll()
  if (!silent && real.baby) toast(`已切换到「${real.baby.name}」`, 'info', 1800)
}

export async function initReal() {
  if (real.connecting) return
  real.connecting = true
  real.error = ''
  try {
    await ensureToken(true)
    // 探活：后端不在线时给出明确提示
    await loadBabies()
    let saved = null
    try {
      saved = Number(localStorage.getItem('sdc_real_baby')) || null
    } catch {
      saved = null
    }
    const pick = real.babies.find((b) => b.id === saved) || real.babies[0] || null
    if (pick) await switchBaby(pick.id, { silent: true })
    else real.baby = null
    real.ready = true
  } catch (e) {
    real.error = e.message || '无法连接真实后端'
    real.ready = false
  } finally {
    real.connecting = false
  }
}

// ------------------------------------------------------------------ 真实 AI 对话（SSE）
function traceStageFromEvent(ev) {
  const p = ev.payload || {}
  if (ev.node === 'classify') {
    return {
      kind: 'classify',
      label: `意图分类 · ${INTENT_LABELS[p.intent] || p.intent || '—'}`,
      sub: `${SOURCE_LABELS[p.intent_source] || p.intent_source || '—'} ${Math.round((p.intent_conf || 0) * 100)}% · 域 ${p.domain || '—'}`,
      tone: 'blue',
    }
  }
  if (ev.node === 'precheck') {
    const miss = p.missing || []
    return {
      kind: 'precheck',
      label: miss.length ? `槽位校验 · 缺少 ${miss.join(' / ')}` : '槽位校验 · 通过',
      tone: miss.length ? 'amber' : 'slate',
    }
  }
  if (ev.node === 'plan') {
    const tools = (p.plan || []).map((s) => TOOL_LABELS[s.tool] || s.tool)
    return { kind: 'plan', label: `规划 ${tools.length} 步 · ${tools.join(' → ')}`, tone: 'violet' }
  }
  if (ev.node === 'execute') {
    const steps = p.steps || []
    if (!steps.length) return null
    return {
      kind: 'execute',
      label: `工具执行 ${steps.length} 步 · ${steps.map((s) => TOOL_LABELS[s.tool] || s.tool).join(' / ')}`,
      tone: 'emerald',
    }
  }
  if (ev.node === 'reflect') {
    if (p.decision === 'replan') return { kind: 'reflect', label: '反思 · 触发重规划', tone: 'amber' }
    return { kind: 'reflect', label: '反思 · 结果校验通过', tone: 'slate' }
  }
  if (ev.node === 'confirm') {
    return { kind: 'confirm', label: p.awaiting ? '确认门 · interrupt 挂起，等待家长确认' : '确认门 · 已恢复 checkpoint', tone: 'amber' }
  }
  if (ev.node === 'respond') {
    return { kind: 'respond', label: '生成回复', tone: 'blue' }
  }
  return null
}

export async function sendChat(text) {
  const raw = (text ?? real.chat.input ?? '').trim()
  if (!raw) return
  if (!canOperate()) return
  if (!real.baby) {
    toast('请先添加宝宝档案', 'warning')
    return
  }
  if (real.chat.sending) return
  real.chat.input = ''
  real.chat.sending = true
  real.chat.error = ''
  real.chat.liveTrace = []
  real.tab = 'chat'

  const at = new Date().toISOString()
  real.messages.push({ id: `u-${Date.now()}`, role: 'user', content: raw, at, local: true })
  real.messages.push({ id: `a-${Date.now()}`, role: 'assistant', content: '', at, pending: true, liveTrace: [], meta: {} })
  const msg = real.messages[real.messages.length - 1]

  try {
    const token = await ensureToken()
    const res = await fetch('/real/api/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Role': store.role,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ baby_id: real.babyId, text: raw }),
    })
    if (!res.ok) {
      let j = {}
      try {
        j = await res.json()
      } catch {
        /* ignore */
      }
      throw new Error(errText(j) || `请求失败（HTTP ${res.status}）`)
    }

    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let buf = ''
    let doneEv = null
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      buf = buf.replace(/\r\n/g, '\n')
      let idx
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, idx)
        buf = buf.slice(idx + 2)
        const line = chunk.split('\n').find((l) => l.startsWith('data:'))
        if (!line) continue
        let ev
        try {
          ev = JSON.parse(line.slice(5).trim())
        } catch {
          continue
        }
        if (ev.event === 'node') {
          const stage = traceStageFromEvent(ev)
          if (stage) {
            real.chat.liveTrace.push(stage)
            msg.liveTrace.push(stage)
          }
        } else if (ev.event === 'done') {
          doneEv = ev
          msg.content = ev.reply || '（空回复）'
          msg.pending = false
          msg.meta = {
            intent: ev.intent,
            domain: ev.domain,
            intent_source: ev.intent_source,
            followup: ev.followup,
            awaiting_confirm: ev.awaiting_confirm,
            trace: ev.trace || [],
          }
          msg.awaiting = !!ev.awaiting_confirm
        } else if (ev.event === 'error') {
          msg.content = `出错了：${ev.message || '未知错误'}`
          msg.pending = false
          msg.error = true
        }
      }
    }
    if (!doneEv && !msg.content) {
      msg.content = '（没有收到回复内容）'
      msg.pending = false
      msg.error = true
    }
  } catch (e) {
    msg.pending = false
    msg.content = `请求失败：${e.message || '网络异常'}`
    msg.error = true
    real.chat.error = e.message || '对话失败'
    toast(`对话失败：${e.message || '网络异常'}`, 'error', 4200)
  } finally {
    real.chat.sending = false
    real.chat.liveTrace = []
    await refreshAll()
  }
}

export async function confirmGate(kind) {
  if (real.chat.sending) return
  await sendChat(kind === 'cancel' ? '取消' : '确认')
}

// ------------------------------------------------------------------ 照护记录
export async function addRecord(payload) {
  if (!canOperate()) return false
  if (!real.baby) return false
  try {
    await realFetch('/api/records', {
      method: 'POST',
      body: { baby_id: real.babyId, ...payload },
    })
    toast('照护记录已写入 PostgreSQL', 'success', 2400)
    real.sheet = null
    await Promise.all([loadToday(), loadRecords()])
    return true
  } catch (e) {
    toast(e.message || '写入失败', 'error', 4200)
    return false
  }
}

export function deleteRecord(rec, label) {
  if (!canOperate()) return
  openConfirm({
    title: '删除这条照护记录？',
    message: `将从 care_records 中永久删除「${label || rec.record_type}」记录（#${rec.id}），今日汇总同步重算。`,
    confirmText: '删除记录',
    danger: true,
    onConfirm: async () => {
      try {
        await realFetch(`/api/records/${rec.id}`, { method: 'DELETE' })
        toast('记录已删除', 'success', 2000)
        await Promise.all([loadToday(), loadRecords()])
      } catch (e) {
        toast(e.message || '删除失败', 'error', 4200)
      }
    },
  })
}

// ------------------------------------------------------------------ 宝宝档案
export async function addBaby(form) {
  if (!canOperate()) return false
  try {
    const created = await realFetch('/api/babies', {
      method: 'POST',
      body: {
        name: form.name,
        gender: form.gender,
        birth_date: form.birth_date,
        gestational_weeks: Number(form.gestational_weeks || 40),
        birth_weight_kg: form.birth_weight_kg ? Number(form.birth_weight_kg) : null,
      },
    })
    toast(`宝宝「${created.name}」已创建，疫苗计划自动生成`, 'success', 2800)
    await loadBabies()
    real.sheet = null
    await switchBaby(created.id, { silent: true })
    return true
  } catch (e) {
    toast(e.message || '创建失败', 'error', 4200)
    return false
  }
}

export function deleteBaby(b) {
  if (!canOperate()) return
  if (!b) return
  openConfirm({
    title: `删除宝宝「${b.name}」？`,
    message: '将级联删除该宝宝的照护记录、疫苗计划、日报周报与对话消息，并清除 LangGraph checkpoint 线程记忆。此操作不可恢复。',
    confirmText: '永久删除',
    danger: true,
    onConfirm: async () => {
      try {
        await realFetch(`/api/babies/${b.id}`, { method: 'DELETE' })
        toast(`宝宝「${b.name}」已删除`, 'success', 2400)
        await loadBabies()
        if (real.babyId === b.id) {
          const next = real.babies[0]
          if (next) await switchBaby(next.id, { silent: true })
          else {
            real.babyId = null
            real.baby = null
            real.today = null
            real.records = []
            real.vaccines = { items: [], pending: 0 }
            real.reports = []
            real.messages = []
            real.state = { waiting: false, pending: {}, messages: 0 }
          }
        }
      } catch (e) {
        toast(e.message || '删除失败', 'error', 4200)
      }
    },
  })
}

// ------------------------------------------------------------------ 报告
export async function generateReport(type) {
  if (!canOperate()) return
  if (real.loading.reportGen) return
  real.loading.reportGen = type
  try {
    await realFetch('/api/reports/generate', {
      method: 'POST',
      body: { baby_id: real.babyId, report_type: type === 'weekly' ? 'weekly' : 'daily', days_ago: 0 },
    })
    toast(`${type === 'weekly' ? '周报' : '日报'}已生成并落库`, 'success', 2600)
    await loadReports()
  } catch (e) {
    toast(e.message || '报告生成失败', 'error', 4600)
  } finally {
    real.loading.reportGen = ''
  }
}

export function clearChat() {
  if (!canOperate()) return
  openConfirm({
    title: '清空当前宝宝的对话与记忆？',
    message: '将删除该宝宝的全部 chat_messages 并清除 LangGraph checkpoint 线程，下一轮对话会从空白记忆开始。',
    confirmText: '清空对话',
    danger: true,
    onConfirm: async () => {
      try {
        await realFetch(`/api/chat/history?baby_id=${real.babyId}`, { method: 'DELETE' })
        toast('对话记录与 checkpoint 记忆已清空', 'success', 2400)
        await Promise.all([loadState(), loadHistory()])
      } catch (e) {
        toast(e.message || '清空失败', 'error', 4200)
      }
    },
  })
}

// ------------------------------------------------------------------ 左栏引导场景（真实发送到后端）
export function runScenario(text) {
  if (!real.ready) {
    toast('真实后端尚未连接，请先启动 super-dad-ai 后端（8001）', 'error', 4200)
    return
  }
  if (real.chat.sending) {
    toast('上一轮对话仍在生成中，请稍候', 'info', 2000)
    return
  }
  real.tab = 'chat'
  sendChat(text)
}

export function openChat(prefill = '') {
  real.tab = 'chat'
  if (prefill) real.chat.input = prefill
}
