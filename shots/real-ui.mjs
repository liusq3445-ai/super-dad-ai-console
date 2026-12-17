// 真实接入版 UI 走查：无头 Chrome + CDP，验证家长端真实 App 与监控台各视图
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 9334
const URL = 'http://127.0.0.1:8787/'
const OUT = path.resolve('shots')
const PROFILE = path.join(os.tmpdir(), 'chrome-sdc-cdp-real')
fs.mkdirSync(OUT, { recursive: true })

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--window-size=1680,1000',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

let ws = null
let seq = 0
const pending = new Map()
const errors = []
const notes = []

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`CDP timeout: ${method}`))
    }, 20000)
    pending.set(id, { resolve, reject, timer })
    ws.send(JSON.stringify({ id, method, params }))
  })
}

async function evalJS(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) {
    throw new Error('eval error: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text))
  }
  return r.result?.value
}

async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64'))
  console.log('shot:', name)
}

async function waitFor(expr, timeout = 15000, label = '') {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    if (await evalJS(`!!(${expr})`)) return true
    await wait(250)
  }
  notes.push(`TIMEOUT waitFor ${label || expr}`)
  console.warn('  ! waitFor timeout:', label || expr)
  return false
}

async function clickText(text, exact = false) {
  const ok = await evalJS(`(() => {
    const t = ${JSON.stringify(text)};
    const btns = [...document.querySelectorAll('button')];
    const b = btns.find((x) => !x.disabled && (${exact ? 'x.textContent.trim() === t' : 'x.textContent.includes(t)'}));
    if (!b) return false;
    b.click();
    return true;
  })()`)
  if (!ok) {
    notes.push(`button not found/enabled: ${text}`)
    console.warn('  ! button not found/enabled:', text)
  }
  return ok
}

async function clickNav(label) {
  const ok = await evalJS(`(() => {
    const nav = document.querySelector('nav');
    if (!nav) return false;
    const b = [...nav.querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(label)}));
    if (!b) return false;
    b.click();
    return true;
  })()`)
  if (!ok) {
    notes.push(`nav not found: ${label}`)
    console.warn('  ! nav not found:', label)
  }
  await wait(800)
  return ok
}

async function clickPhoneTab(label) {
  const ok = await evalJS(`(() => {
    const btns = [...document.querySelectorAll('button')].filter((x) => x.textContent.trim() === ${JSON.stringify(label)});
    const b = btns[btns.length - 1];
    if (!b) return false;
    b.click();
    return true;
  })()`)
  if (!ok) {
    notes.push(`phone tab not found: ${label}`)
    console.warn('  ! phone tab not found:', label)
  }
  await wait(450)
  return ok
}

async function waitChatIdle(timeout = 60000) {
  // 先等进入发送态（textarea disabled），再等恢复可输入
  const seenDisabled = await waitFor(
    `(() => { const t = document.querySelector('textarea'); return t && t.disabled })()`,
    6000,
    'chat sending start',
  )
  if (!seenDisabled) {
    // 可能极快完成，或根本没发出去
    await wait(2500)
  }
  const ok = await waitFor(
    `(() => { const t = document.querySelector('textarea'); return t && !t.disabled })()`,
    timeout,
    'chat idle',
  )
  await wait(1200)
  return ok
}

async function run() {
  let wsUrl = null
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page?.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl
        break
      }
    } catch {
      /* retry */
    }
    await wait(300)
  }
  if (!wsUrl) throw new Error('Chrome CDP not ready')

  ws = new WebSocket(wsUrl)
  await new Promise((res, rej) => {
    ws.onopen = res
    ws.onerror = rej
  })
  ws.onmessage = (ev) => {
    let msg
    try {
      msg = JSON.parse(ev.data)
    } catch {
      return
    }
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id)
      pending.delete(msg.id)
      clearTimeout(p.timer)
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)))
      else p.resolve(msg.result || {})
      return
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails
      errors.push('EXCEPTION: ' + (d.exception?.description || d.text))
    }
    if (msg.method === 'Runtime.consoleAPICalled' && (msg.params.type === 'error' || msg.params.type === 'warning')) {
      errors.push(
        msg.params.type.toUpperCase() + ': ' + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '),
      )
    }
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1680,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await send('Page.navigate', { url: URL })

  // 1) 等待真实数据与家长端就绪
  const ready = await waitFor(
    `document.body.innerText.includes('家长端 App') && document.body.innerText.includes('真实数据接入') && document.body.innerText.includes('今日照护记录')`,
    25000,
    'console + phone ready',
  )
  notes.push(ready ? 'PASS 监控台与真实家长端均已连接' : 'FAIL 页面未就绪')
  await wait(1500)
  await shot('real-01-home.png')

  // 2) 场景按钮：生长百分位评估（真实 LLM + 工具调用，仅追加对话）
  const before = await evalJS(`document.body.innerText.includes('生长百分位评估')`)
  if (!process.env.SKIP_CHAT) {
    await clickText('生长百分位评估')
    await waitChatIdle(60000)
    await shot('real-02-growth-chat.png')
    const reply = await evalJS(`(() => {
      const area = document.querySelector('textarea');
      if (!area) return '';
      let root = area;
      for (let i = 0; i < 8 && root.parentElement; i++) root = root.parentElement;
      return root.innerText.slice(-600);
    })()`)
    notes.push(`场景点击=${before} 对话尾部片段: ${String(reply).replace(/\s+/g, ' ').slice(-260)}`)
  } else {
    notes.push('SKIP_CHAT=1 跳过对话场景（沿用上次真实截图）')
  }

  // 3) 手机 Tab 逐一切换
  await clickPhoneTab('记录')
  await shot('real-03-records.png')
  await clickPhoneTab('疫苗')
  await shot('real-04-vaccines.png')
  await clickPhoneTab('报告')
  await shot('real-05-reports.png')

  // 4) 宝宝档案 sheet
  await clickPhoneTab('首页')
  await clickText('小满')
  await wait(600)
  const sheetOpen = await evalJS(`document.body.innerText.includes('宝宝档案') && document.body.innerText.includes('添加宝宝')`)
  await shot('real-06-baby-sheet.png')
  notes.push(`宝宝档案 sheet 打开=${sheetOpen}`)
  // 关闭 sheet（点遮罩）
  await evalJS(`(() => { const el = document.querySelector('.bg-slate-900\\\\/45'); if (el) el.click(); return true })()`)
  await wait(600)

  // 5) 只读角色视角
  await clickText('管理员视角')
  await wait(500)
  await clickText('只读分析')
  await wait(1200)
  const ro = await evalJS(`document.body.innerText.includes('只读视角：可浏览真实数据')`)
  const scenarioDisabled = await evalJS(`(() => {
    const b = [...document.querySelectorAll('button')].filter((x) => x.textContent.includes('生长百分位评估'));
    return b.length > 0 && b.every((x) => x.disabled);
  })()`)
  await shot('real-07-viewer-readonly.png')
  notes.push(`只读提示=${ro} 场景按钮禁用=${scenarioDisabled}`)
  // 切回管理员
  await clickText('只读视角')
  await wait(500)
  await clickText('超级管理员')
  await wait(1000)

  // 6) 各监控台视图
  await clickNav('告警')
  await shot('real-08-view-alerts.png')
  // 若有可确认告警则走一遍确认 → 关闭
  const openAck = await evalJS(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => !x.disabled && x.textContent.includes('确认处理'));
    if (!b) return false; b.click(); return true;
  })()`)
  if (openAck) {
    await wait(1200)
    await shot('real-08b-alert-acked.png')
    const openResolve = await evalJS(`(() => {
      const b = [...document.querySelectorAll('button')].find((x) => !x.disabled && x.textContent.includes('关闭告警'));
      if (!b) return false; b.click(); return true;
    })()`)
    if (openResolve) {
      await wait(1200)
      await shot('real-08c-alert-resolved.png')
    }
    notes.push(`告警 UI 确认=${openAck} 关闭=${openResolve}`)
  }

  await clickNav('数据')
  await shot('real-09-view-db.png')
  await clickNav('用户')
  await shot('real-10-view-users.png')
  await clickNav('任务')
  await shot('real-11-view-tasks.png')
  await clickNav('Agent')
  await wait(300)
  await shot('real-12-view-agent.png')
  await clickNav('日志')
  await shot('real-13-view-logs.png')
  await clickNav('权限')
  await shot('real-14-view-access.png')
  await clickNav('总览')
  await wait(1000)
  await shot('real-15-overview-after.png')

  const bodyTail = await evalJS(`document.body.innerText.replace(/\\s+/g, ' ').slice(0, 900)`)
  notes.push('页面文本摘要: ' + bodyTail.slice(0, 500))

  console.log('\n=== checkpoints ===')
  console.log(notes.join('\n'))
  console.log('\n=== console/runtime errors ===')
  console.log(errors.length ? errors.join('\n') : '(none)')
}

try {
  await run()
} catch (e) {
  console.error('RUN FAILED:', e)
  console.log('errors so far:', errors)
  console.log('notes so far:', notes)
} finally {
  try {
    ws?.close()
  } catch {
    /* ignore */
  }
  spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' })
  await wait(400)
  process.exit(0)
}
