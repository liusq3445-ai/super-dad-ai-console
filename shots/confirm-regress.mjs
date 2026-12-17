// 回归：确认门挂起 → 取消，验证 confirm 节点补写「确认吗」消息后仍正常恢复
const BASE = process.env.BASE || 'http://127.0.0.1:8001'
const j = (r) => r.json()

const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'demo', password: 'demo123' }),
}).then(j)
const token = login.token
const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }

const vs = await fetch(`${BASE}/api/babies/1/vaccines`, { headers: H }).then(j)
const next = (vs.items || []).find((v) => v.status !== 'done')
console.log('选中待接种:', next.name, '第' + next.dose + '剂')

async function ask(text) {
  const r = await fetch(`${BASE}/api/chat/stream`, {
    method: 'POST', headers: H, body: JSON.stringify({ baby_id: 1, text }),
  })
  const raw = (await r.text()).replace(/\r\n/g, '\n')
  const evs = []
  for (const frame of raw.split('\n\n')) {
    const line = frame.split('\n').find((l) => l.startsWith('data:'))
    if (!line) continue
    try { evs.push(JSON.parse(line.slice(5).trim())) } catch {}
  }
  return evs
}

const before = await fetch(`${BASE}/api/chat/state?baby_id=1`, { headers: H }).then(j)
console.log('初始 state:', JSON.stringify({ waiting: before.waiting, messages: before.messages }))

const e1 = await ask(`${next.name}第${next.dose}剂已经打了`)
const d1 = e1.find((e) => e.event === 'done') || {}
const st1 = await fetch(`${BASE}/api/chat/state?baby_id=1`, { headers: H }).then(j)
console.log('挂起轮: awaiting=', d1.awaiting_confirm, 'reply=', d1.reply)
console.log('         state:', JSON.stringify({ waiting: st1.waiting, messages: st1.messages, pending: st1.pending?.tool }))

const e2 = await ask('取消')
const d2 = e2.find((e) => e.event === 'done') || {}
const st2 = await fetch(`${BASE}/api/chat/state?baby_id=1`, { headers: H }).then(j)
console.log('取消轮: nodes=', e2.filter((e) => e.event === 'node').map((e) => e.node).join('→'), 'reply=', d2.reply)
console.log('         state:', JSON.stringify({ waiting: st2.waiting, messages: st2.messages }))

// 再看 checkpoint messages 里是否已包含「确认吗」这句
const hist = await fetch(`${BASE}/api/chat/history?baby_id=1&limit=3`, { headers: H }).then(j)
console.log('最近3条 chat_messages:', hist.map((h) => `${h.role}:${h.content.slice(0, 24)}`).join(' | '))
