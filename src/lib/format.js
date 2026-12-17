export function fmtInt(n) {
  return Number(n ?? 0).toLocaleString('en-US')
}

export function fmtCompact(n) {
  const v = Number(n ?? 0)
  if (v >= 10000) return `${(v / 10000).toFixed(1)}w`
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`
  return String(v)
}

function pad(n) {
  return String(n).padStart(2, '0')
}

export function fmtClock(ts) {
  const d = new Date(ts)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fmtHMS(ts) {
  const d = new Date(ts)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function fmtHMSms(ts) {
  const d = new Date(ts)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`
}

export function fmtDateTime(ts) {
  const d = new Date(ts)
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function fmtDate(ts) {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function timeAgo(ts, now = Date.now()) {
  const diff = Math.max(0, Math.floor((now - new Date(ts).getTime()) / 1000))
  if (diff < 5) return '刚刚'
  if (diff < 60) return `${diff} 秒前`
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`
  if (diff < 86400) {
    const h = Math.floor(diff / 3600)
    const m = Math.floor((diff % 3600) / 60)
    return m ? `${h} 小时 ${m} 分前` : `${h} 小时前`
  }
  const days = Math.floor(diff / 86400)
  return `${days} 天前`
}

export function fmtMs(ms) {
  const v = Number(ms || 0)
  if (v < 1000) return `${v} ms`
  if (v < 60000) return `${(v / 1000).toFixed(2).replace(/0$/, '')} s`
  return `${Math.floor(v / 60000)} 分 ${Math.round((v % 60000) / 1000)} 秒`
}

export function fmtDuration(ms) {
  const v = Number(ms || 0)
  if (!v) return '—'
  if (v < 1000) return `${v} ms`
  if (v < 60000) return `${(v / 1000).toFixed(1)} s`
  return `${(v / 60000).toFixed(1)} min`
}

export function fmtNumShort(v) {
  const n = Number(v || 0)
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

export function hexA(hex, alpha) {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function cut(s, n = 18) {
  const t = String(s || '')
  return t.length > n ? `${t.slice(0, n)}…` : t
}
