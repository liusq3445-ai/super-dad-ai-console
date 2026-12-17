// 验证「追问承接」修复：生长评估反问 → 只补 80cm,15kg 应沿用 growth 域
const BASE = process.env.BASE || 'http://127.0.0.1:8001'

async function login() {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'demo', password: 'demo123' }),
  })
  const j = await r.json()
  return j.token
}

async function ask(token, babyId, text) {
  const r = await fetch(`${BASE}/api/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ baby_id: babyId, text }),
  })
  const raw = await r.text()
  const events = []
  for (const frame of raw.replace(/\r\n/g, '\n').split('\n\n')) {
    const line = frame.split('\n').find((l) => l.startsWith('data:'))
    if (!line) continue
    try { events.push(JSON.parse(line.slice(5).trim())) } catch {}
  }
  return events
}

const token = await login()
const state0 = await (await fetch(`${BASE}/api/chat/state?baby_id=1`, {
  headers: { Authorization: `Bearer ${token}` },
})).json()
console.log('state before:', JSON.stringify({ waiting: state0.waiting, messages: state0.messages }))

const cases = [
  ['第1轮', '计算一下宝宝当前生长百分位'],
  ['第2轮', '80cm,15kg'],
]
for (const [label, text] of cases) {
  const evs = await ask(token, 1, text)
  const done = evs.find((e) => e.event === 'done') || {}
  const cls = evs.find((e) => e.event === 'node' && e.node === 'classify')
  const pre = evs.find((e) => e.event === 'node' && e.node === 'precheck')
  const plan = evs.find((e) => e.event === 'node' && e.node === 'plan')
  const exec = evs.find((e) => e.event === 'node' && e.node === 'execute')
  console.log(`\n== ${label}: ${text}`)
  console.log('  classify :', JSON.stringify({ intent: cls?.payload?.intent, source: cls?.payload?.intent_source, inherited: cls?.payload?.inherited, domain: cls?.payload?.domain, slots: cls?.payload?.slots }))
  console.log('  precheck :', JSON.stringify(pre?.payload))
  console.log('  plan     :', JSON.stringify(plan?.payload))
  console.log('  execute  :', JSON.stringify(exec?.payload))
  console.log('  intent/source/domain:', done.intent, done.intent_source, done.domain, 'followup=', done.followup)
  console.log('  reply:', done.reply)
  console.log('  nodes:', evs.filter((e) => e.event === 'node').map((e) => e.node).join('→'))
}

const state1 = await (await fetch(`${BASE}/api/chat/state?baby_id=1`, {
  headers: { Authorization: `Bearer ${token}` },
})).json()
console.log('\nstate after:', JSON.stringify({ waiting: state1.waiting, messages: state1.messages }))
