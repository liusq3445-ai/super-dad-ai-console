// 一键停止：按端口查找并结束监控台（默认 8787）与真实后端（默认 8001）的监听进程
// 用法：node scripts/stop-demo.mjs [--port=8787] [--backend-port=8001]
import { spawnSync } from 'node:child_process'
import '../server/load-env.mjs'

function argValue(name) {
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`))
  if (eq) return eq.slice(name.length + 3)
  const i = process.argv.indexOf(`--${name}`)
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) return process.argv[i + 1]
  return ''
}

const PORT = Number(argValue('port') || process.env.PORT || process.env.API_PORT || 8787)
const BACKEND_PORT = Number(argValue('backend-port') || process.env.BACKEND_PORT || 8001)

function listeners(port) {
  if (process.platform !== 'win32') return []
  const r = spawnSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' })
  const pids = new Set()
  for (const line of String(r.stdout || '').split(/\r?\n/)) {
    if (!/LISTENING/i.test(line)) continue
    // 形如：TCP  127.0.0.1:8787  0.0.0.0:0  LISTENING  33120
    const m = line.trim().match(/^TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)$/i)
    if (m && Number(m[1]) === port) pids.add(m[2])
  }
  return [...pids]
}

let stopped = 0
for (const [label, port] of [
  ['监控台', PORT],
  ['真实后端', BACKEND_PORT],
]) {
  if (process.platform !== 'win32') {
    console.log(`[跳过] ${label} 端口 ${port}：当前一键停止仅支持 Windows（请手动 Ctrl+C）`)
    continue
  }
  const pids = listeners(port)
  if (!pids.length) {
    console.log(`[未运行] ${label}（端口 ${port}）没有监听进程`)
    continue
  }
  for (const pid of pids) {
    // 监听进程本身是叶子进程（node 服务 / python 后端），不需要 /T：
    // /T 在部分 Windows 上会尝试结束无关子句柄并报「操作无法支持」且输出 GBK 乱码
    let r = spawnSync('taskkill', ['/PID', pid, '/F'], { encoding: 'utf8' })
    if (r.status !== 0) {
      // 可能刚刚自行退出，稍等再确认一次
      spawnSync('ping', ['-n', '1', '-w', '300', '127.0.0.1'], { stdio: 'ignore' })
      const still = listeners(port).includes(pid)
      if (still) {
        r = spawnSync('taskkill', ['/PID', pid, '/T', '/F'], { encoding: 'utf8' })
      } else {
        r = { status: 0 }
      }
    }
    if (r.status === 0) {
      stopped++
      console.log(`[已停止] ${label} 端口 ${port}（PID ${pid}）`)
    } else {
      console.log(`[失败] ${label} 端口 ${port}（PID ${pid}）：结束进程失败，请以管理员身份重试`)
    }
  }
}

console.log(stopped ? `\n共停止 ${stopped} 个进程。` : '\n没有需要停止的进程。')
