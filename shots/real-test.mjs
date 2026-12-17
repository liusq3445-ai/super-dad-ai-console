// 真实链路自测：通过监控台 /real 代理验证登录、对话、确认门、记录、报告与 RBAC
import { DEMO_USER, DEMO_PASS } from '../server/config.mjs'

const BASE = 'http://127.0.0.1:8787'
const out = (...a) => console.log(...a)

async function req(path, { method = 'GET', body, token, role = 'admin', base = BASE } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'X-Role': role,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const ct = res.headers.get('content-type') || ''
  const data = ct.includes('json') ? await res.json() : await res.text()
  return { status: res.status, data }
}

async function streamChat(token, babyId, text, role = 'admin') {
  const res = await fetch(`${BASE}/real/api/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Role': role, Authorization: `Bearer ${token}` },
    body: JSON.stringify({ baby_id: babyId, text }),
  })
  if (!res.ok) return { status: res.status, error: await res.text() }
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  const nodes = []
  let done = null
  while (true) {
    const { value, done: end } = await reader.read()
    if (end) break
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
      if (ev.event === 'node') nodes.push(ev.node)
      if (ev.event === 'done') done = ev
      if (ev.event === 'error') out('  [sse error]', ev.message)
    }
  }
  return { status: res.status, nodes, done }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
function check(name, ok, info = '') {
  results.push({ name, ok })
  out(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? ' — ' + info : ''}`)
}

async function main() {
  const login = await req('/real/api/auth/login', { method: 'POST', body: { username: DEMO_USER, password: DEMO_PASS } })
  check('真实后端登录（经代理）', login.status === 200 && !!login.data.token)
  const token = login.data.token

  const babies = await req('/real/api/babies', { token })
  check('读取真实宝宝档案', babies.status === 200 && Array.isArray(babies.data) && babies.data.length > 0, babies.data?.map((b) => b.name).join('/'))
  const baby = babies.data.find((b) => b.name === '小满') || babies.data[0]

  // 1) 普通对话：记录喂养
  const before1 = await req('/api/bootstrap')
  const beforeK = before1.data.kpis
  const r1 = await streamChat(token, baby.id, '今天上午十点喂了 150ml 奶')
  out('  Q1 nodes:', r1.nodes?.join('→'), '| intent:', r1.done?.intent, '| awaiting:', r1.done?.awaiting_confirm)
  out('  A1:', (r1.done?.reply || '').replace(/\s+/g, ' ').slice(0, 110))
  check('真实 AI 对话：记录喂养（SSE 多节点）', r1.status === 200 && r1.done?.intent === 'care_record' && !!r1.done?.reply)

  await sleep(4200)
  const after1 = await req('/api/bootstrap')
  const d1 = after1.data.activities?.[0]
  out('  KPI 今日照护记录:', beforeK.recordsToday.display, '→', after1.data.kpis.recordsToday.display, '| 对话:', beforeK.aiSessions.display, '→', after1.data.kpis.aiSessions.display)
  out('  activity:', d1?.headline, JSON.stringify((d1?.deltas || []).map((x) => `${x.label} ${x.beforeText}→${x.afterText}(${x.deltaText})`)))
  check('监控台实时感知真实落库（KPI + activity diff）', Number(after1.data.kpis.recordsToday.value) > Number(beforeK.recordsToday.value) && !!d1)

  // 2) 真实记录写入接口
  const rec = await req('/real/api/records', {
    method: 'POST', token, body: { baby_id: baby.id, record_type: 'sleep', duration_min: 45, wake_count: 0 },
  })
  check('手动新增照护记录（POST /api/records）', rec.status === 200 && rec.data.ok)
  if (rec.data?.id) {
    const del = await req(`/real/api/records/${rec.data.id}`, { method: 'DELETE', token })
    check('删除照护记录（DELETE /api/records/:id）', del.status === 200)
  }

  // 3) 疫苗确认门（interrupt + 确认）
  const vax0 = await req(`/real/api/babies/${baby.id}/vaccines`, { token })
  const pending = (vax0.data.items || []).filter((v) => v.status === 'pending').sort((a, b) => a.days - b.days)
  const v = pending[0]
  out('  选择待接种剂次：', v.name, '第', v.dose, '剂')
  const r2 = await streamChat(token, baby.id, `${v.name}第${v.dose}剂已经打了`)
  out('  Q2 nodes:', r2.nodes?.join('→'), '| awaiting:', r2.done?.awaiting_confirm)
  out('  A2:', (r2.done?.reply || '').slice(0, 100))
  check('确认门：写操作先挂起（awaiting_confirm=true）', r2.status === 200 && r2.done?.awaiting_confirm === true)

  await sleep(3500)
  const mid = await req('/api/bootstrap')
  const pnd = mid.data.alerts.find((a) => a.id.startsWith('PND-'))
  out('  挂起后：待确认动作', mid.data.kpis.pendingConfirms.display, '| PND 告警:', pnd?.title || '无', '| running 任务:', mid.data.tasks.filter((t) => t.status === 'running').map((t) => t.id).join(','))
  check('监控台识别 checkpoint 挂起（待确认 + 告警 + 任务）', Number(mid.data.kpis.pendingConfirms.value) >= 1 && !!pnd)

  const r3 = await streamChat(token, baby.id, '确认')
  out('  Q3 nodes:', r3.nodes?.join('→'))
  out('  A3:', (r3.done?.reply || '').slice(0, 100))
  const vax1 = await req(`/real/api/babies/${baby.id}/vaccines`, { token })
  const doneNow = (vax1.data.items || []).filter((x) => x.status === 'done').length
  const doneBefore = (vax0.data.items || []).filter((x) => x.status === 'done').length
  check('确认后真实写入 vaccine_plan（done +1，挂起消费）', doneNow === doneBefore + 1)

  // 4) 体温记录 → 派生告警
  const r4 = await streamChat(token, baby.id, '宝宝刚才量了体温 38.9℃，有点烫')
  out('  Q4 nodes:', r4.nodes?.join('→'), '| intent:', r4.done?.intent)
  out('  A4:', (r4.done?.reply || '').replace(/\s+/g, ' ').slice(0, 110))
  check('体温记录对话返回', r4.status === 200 && !!r4.done?.reply)
  await sleep(3500)
  const after4 = await req('/api/bootstrap')
  const fev = after4.data.alerts.find((a) => a.id.startsWith('FEV-'))
  check('真实体温记录派生高热告警', !!fev, fev ? `${fev.title} (${fev.level})` : '未发现')

  // 5) 报告生成
  const rpt = await req('/real/api/reports/generate', { method: 'POST', token, body: { baby_id: baby.id, report_type: 'daily', days_ago: 0 } })
  check('真实后端生成今日日报', rpt.status === 200 && !!rpt.data?.content, `period=${rpt.data?.period || ''} len=${rpt.data?.content?.length || 0}`)
  out('  报告正文:', (rpt.data?.content || '').replace(/\s+/g, ' ').slice(0, 110))
  await sleep(3200)
  const after5 = await req('/api/bootstrap')
  const rptTask = after5.data.tasks.find((t) => t.kind === 'report' && t.type === '日报生成')
  out('  任务列表报告数:', after5.data.tasks.filter((t) => t.kind === 'report').length, '| 最新:', rptTask?.id, rptTask?.note)

  // 6) 数据与用户接口 / 脱敏
  const usersAdmin = await req('/api/users', { role: 'admin' })
  const usersViewer = await req('/api/users', { role: 'viewer' })
  out('  admin 账号:', usersAdmin.data.items?.map((x) => x.parentName).join('/'), '| viewer 账号:', usersViewer.data.items?.map((x) => x.parentName).join('/'))
  check('用户列表账号脱敏按权限生效', usersAdmin.data.canContact === true && usersViewer.data.canContact === false && usersViewer.data.items.every((x) => x.accountMasked))
  const dbInfo = await req('/api/db')
  check('数据与知识库概览（Postgres 行数 + kb_docs）', dbInfo.status === 200 && dbInfo.data.tables?.length > 5 && dbInfo.data.kbDocs?.length > 0, `dbSize=${dbInfo.data.dbSizeBytes}`)

  // 7) RBAC
  const viewerRec = await req('/real/api/records', { method: 'POST', role: 'viewer', token, body: { baby_id: baby.id, record_type: 'other', note: 'should fail' } })
  check('viewer 写记录被代理拒绝（403 + 审计）', viewerRec.status === 403, viewerRec.data?.error?.slice(0, 40))
  const viewerAudit = await req('/api/audits', { role: 'viewer' })
  check('viewer 查看审计被拒绝（403）', viewerAudit.status === 403)
  if (fev) {
    const ackSupport = await req(`/api/alerts/${fev.id}/ack`, { method: 'POST', role: 'support' })
    check('support 可确认告警', ackSupport.status === 200 && ackSupport.data.alert?.status === 'acked')
    const resolveSupport = await req(`/api/alerts/${fev.id}/resolve`, { method: 'POST', role: 'support' })
    check('support 关闭告警被拒绝（403）', resolveSupport.status === 403)
    const resolveOps = await req(`/api/alerts/${fev.id}/resolve`, { method: 'POST', role: 'ops' })
    check('ops 可关闭告警', resolveOps.status === 200 && resolveOps.data.alert?.status === 'resolved')
  }
  const audits = await req('/api/audits', { role: 'admin' })
  out('  审计条数:', audits.data.items?.length, '| 最新:', audits.data.items?.[0]?.action, audits.data.items?.[0]?.result)
  check('审计日志记录成功/拒绝操作', audits.status === 200 && audits.data.items?.some((x) => x.result === 'denied') && audits.data.items?.some((x) => x.result === 'success'))

  // 8) 任务重新生成（调用真实后端）
  const latestReportTask = after5.data.tasks.find((t) => t.kind === 'report')
  if (latestReportTask) {
    const regen = await req(`/api/tasks/${latestReportTask.id}/regenerate`, { method: 'POST', role: 'admin', body: {} })
    check('报告任务重新生成（真实 LLM）', regen.status === 200 && regen.data.ok, regen.data.error || '')
  }

  const failed = results.filter((r) => !r.ok)
  out(`\n=== ${results.length - failed.length}/${results.length} passed ===`)
  if (failed.length) {
    out('FAILED:', failed.map((f) => f.name).join(' | '))
    process.exitCode = 1
  }
}

main().catch((e) => {
  console.error('TEST CRASH', e)
  process.exit(1)
})
