// 一键启动：真实后端（若未运行）+ 监控台 BFF（端口 8787）+ 自动打开浏览器
// 用法：node scripts/start-demo.mjs [--no-browser] [--port=8787] [--backend-port=8001]
// 环境变量：BACKEND_DIR（真实后端目录）、PORT / HOST、BACKEND_PORT、REAL_API
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import '../server/load-env.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// 真实后端目录：优先 BACKEND_DIR（可写在项目根 .env），否则按同级目录 ../super-dad-ai/backend 查找
const BACKEND_DIR = path.resolve(
  process.env.BACKEND_DIR || path.join(ROOT, '..', 'super-dad-ai', 'backend'),
)

function argValue(name) {
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`))
  if (eq) return eq.slice(name.length + 3)
  const i = process.argv.indexOf(`--${name}`)
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) return process.argv[i + 1]
  return ''
}

const BACKEND_PORT = Number(argValue('backend-port') || process.env.BACKEND_PORT || 8001)
const PORT = Number(argValue('port') || process.env.PORT || process.env.API_PORT || 8787)
// 默认监听 0.0.0.0：本机与局域网（如 http://192.168.14.45:8787）都可访问；--host=127.0.0.1 可限制仅本机
const HOST = argValue('host') || process.env.HOST || '0.0.0.0'
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`
const URL = `http://127.0.0.1:${PORT}`
const REAL_API = process.env.REAL_API || BACKEND_URL
const noBrowser = process.argv.includes('--no-browser') || process.env.NO_BROWSER === '1'

function lanUrls(port) {
  const out = []
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push(`http://${ni.address}:${port}`)
    }
  }
  return out
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log(...a)

function fetchJson(url, timeout = 4000) {
  return fetch(url, { signal: AbortSignal.timeout(timeout) })
    .then(async (r) => ({ ok: r.ok, status: r.status, json: await r.json().catch(() => null) }))
    .catch(() => null)
}

function portBusy(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port })
    const done = (v) => {
      s.destroy()
      resolve(v)
    }
    s.setTimeout(500, () => done(true)) // 超时按占用处理，避免误判后重复起进程
    s.once('connect', () => done(true))
    s.once('error', () => done(false))
  })
}

function openBrowser(url) {
  if (noBrowser) return
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true, windowsHide: true }).unref()
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { stdio: 'ignore', detached: true }).unref()
    } else {
      spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref()
    }
  } catch {
    /* 打不开浏览器不影响服务 */
  }
}

async function waitFor(fn, timeoutMs, onTick) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true
    if (onTick) onTick(Math.round((Date.now() - start) / 1000))
    await sleep(500)
  }
  return false
}

// 后端存活探测用 `/`（毫秒级）；`/api/health` 会真实调用一次 DeepSeek，较慢，只用于展示状态
async function backendAlive() {
  try {
    const r = await fetch(`${BACKEND_URL}/`, { signal: AbortSignal.timeout(2000) })
    return r.status === 200
  } catch {
    return false
  }
}

async function printBackendHealth() {
  const h = await fetchJson(`${BACKEND_URL}/api/health`, 30000)
  const j = h?.json
  if (!j) {
    log('      后端存活，但 /api/health 本次未返回（稍后可在监控台左侧查看系统状态）')
    return
  }
  const ok = (b) => (b ? 'OK' : '异常')
  log(
    `      后端健康 · PostgreSQL ${ok(j.db?.ok)} · LLM ${j.llm?.provider || '?'} ${ok(j.llm?.ok)} · 意图模型 ${ok(j.intent?.ready)} · RAG ${ok(j.rag?.milvus_ok)}`,
  )
}

async function ensureBackend() {
  log(`[1/3] 检查真实后端 ${BACKEND_URL}`)
  if (await backendAlive()) {
    log('      后端已在运行，跳过启动')
    await printBackendHealth()
    return true
  }
  if (await portBusy(BACKEND_PORT)) {
    log(`      [错误] 端口 ${BACKEND_PORT} 已被其他程序占用，且不是 super-dad-ai 后端`)
    log(`             可换端口：start-demo.bat --backend-port=${BACKEND_PORT + 1}`)
    return false
  }

  const py = path.join(BACKEND_DIR, '.venv', 'Scripts', 'python.exe')
  const startPy = path.join(BACKEND_DIR, 'scripts', 'start.py')
  const runPy = path.join(BACKEND_DIR, 'run.py')
  if (!fs.existsSync(BACKEND_DIR)) {
    log(`      [错误] 找不到真实后端目录：${BACKEND_DIR}`)
    log('             可通过环境变量 BACKEND_DIR 指定正确路径')
    return false
  }
  if (!fs.existsSync(py)) {
    log(`      [错误] 找不到后端虚拟环境：${py}`)
    log('             请先在后端目录执行：python -m venv .venv && .venv\\Scripts\\python.exe -m pip install -r requirements.txt')
    return false
  }

  log('      正在启动后端（新窗口，首次连接数据库与加载模型约需 10~30 秒）…')
  let child
  if (fs.existsSync(startPy)) {
    // scripts/start.py 自带端口检查与友好提示；--no-browser 避免弹出后端文档页
    child = spawn(py, [startPy, String(BACKEND_PORT), '--no-browser'], {
      cwd: BACKEND_DIR,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    })
  } else {
    child = spawn(py, [runPy, String(BACKEND_PORT)], {
      cwd: BACKEND_DIR,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      env: { ...process.env, PYTHONPATH: '.' },
    })
  }
  child.unref()

  // 后端就绪以 `/` 返回 200 为准（此时 lifespan 初始化与模型加载已完成）
  let lastSec = -1
  const ready = await waitFor(
    async () => await backendAlive(),
    90000,
    (s) => {
      if (s > 0 && s % 5 === 0 && s !== lastSec) {
        lastSec = s
        process.stdout.write(`      等待后端就绪 ${s}s…\r`)
      }
    },
  )
  process.stdout.write('               \r')
  if (!ready) {
    log('      [错误] 90 秒内后端未就绪，请查看弹出的后端窗口日志')
    log('             若虚拟机未开机，请先启动虚拟机（PostgreSQL 5432 / Milvus 19530，地址见 .env 的 REAL_DB_HOST）')
    return false
  }
  await printBackendHealth()
  return true
}

function runNpm(script) {
  log(`      执行 npm ${script} …`)
  const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', script.split(' '), {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  })
  return r.status === 0
}

async function startConsole() {
  log(`[2/3] 检查监控台 ${URL}`)
  const health = await fetchJson(`${URL}/api/health`, 2500)
  if (health?.ok && health.json?.ok) {
    log('      监控台已在运行，跳过启动')
    return { already: true, child: null }
  }
  if (await portBusy(PORT)) {
    log(`      [错误] 端口 ${PORT} 已被其他程序占用`)
    log(`             可换端口：start-demo.bat --port=${PORT + 1}`)
    return { already: false, child: null, failed: true }
  }

  if (!fs.existsSync(path.join(ROOT, 'node_modules', 'express'))) {
    log('      首次运行：安装监控台依赖…')
    if (!runNpm('install')) {
      log('      [错误] npm install 失败，请手动在项目目录执行 npm install')
      return { already: false, child: null, failed: true }
    }
  }
  if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    log('      尚未构建前端：执行 npm run build …')
    if (!runNpm('run build')) {
      log('      [错误] 前端构建失败')
      return { already: false, child: null, failed: true }
    }
  }

  log('      正在启动监控台服务…')
  const child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.mjs')], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, PORT: String(PORT), HOST, REAL_API },
  })
  const ready = await waitFor(
    async () => {
      const r = await fetchJson(`${URL}/api/health`, 2000)
      return !!r?.ok
    },
    20000,
  )
  if (!ready) {
    log('      [错误] 监控台启动超时，请查看上方日志')
    return { already: false, child, failed: true }
  }
  return { already: false, child }
}

async function main() {
  log('')
  log('  超级奶爸AI · 真实接入版运营监控台')
  log('  ─────────────────────────────────────────────')
  const backendOk = await ensureBackend()
  if (!backendOk) {
    log('\n启动中止：真实后端不可用。监控台与家长端依赖真实后端。')
    process.exitCode = 1
    return
  }

  const { already, child, failed } = await startConsole()
  if (failed) {
    process.exitCode = 1
    return
  }

  log(`[3/3] 打开浏览器 ${URL}`)
  openBrowser(URL)
  if (already) {
    log('\n全部服务均已在运行，可直接使用。')
    return
  }

  log('')
  log(`  本机访问   ${URL}`)
  const lan = HOST === '0.0.0.0' || HOST === '::' ? lanUrls(PORT) : []
  if (lan.length) log(`  局域网访问 ${lan.join('  ')}   （同一局域网的其他电脑/手机可直接打开）`)
  log(`  真实后端   ${BACKEND_URL}   （独立窗口，可单独关闭）`)
  log(`  真实数据库 ${process.env.REAL_DB_HOST || '127.0.0.1'}:${process.env.REAL_DB_PORT || '5432'}/${process.env.REAL_DB_NAME || 'superdad'}`)
  log('  停止监控台 在本窗口按 Ctrl+C')
  log('  全部停止   运行 stop-demo.bat（停止 8787 与 8001）')
  log('')

  // 前台保持，Ctrl+C 时一并结束后台服务
  await new Promise((resolve) => {
    if (!child) return resolve()
    let stopping = false
    const stop = () => {
      if (stopping) return
      stopping = true
      try {
        child.kill()
      } catch {
        /* ignore */
      }
    }
    process.on('SIGINT', () => {
      stop()
      setTimeout(() => resolve(), 300)
    })
    process.on('SIGTERM', () => {
      stop()
      setTimeout(() => resolve(), 300)
    })
    child.on('exit', (code) => {
      if (!stopping) log(`\n监控台进程已退出（code=${code}）`)
      resolve()
    })
  })
}

main().catch((e) => {
  console.error('启动失败：', e)
  process.exitCode = 1
})
