// 单路由整页截图（captureBeyondViewport）
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const BASE = process.env.BASE || 'http://localhost:5199'
const OUT = 'docs/shots-v8'
const PORT = 9334
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const ROUTES = process.argv.slice(2)
mkdirSync(OUT, { recursive: true })

const p = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + process.env.TEMP + '/edge-cdp-jz9',
  '--hide-scrollbars',
  '--no-first-run',
  '--disable-gpu',
  'about:blank',
])

let target = null
for (let i = 0; i < 40; i++) {
  await sleep(500)
  try {
    const list = await (await fetch(`http://localhost:${PORT}/json/list`)).json()
    target = list.find((t) => t.type === 'page')
    if (target) break
  } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
}
const send = (method, params = {}) =>
  new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })) })

await send('Page.enable')
await send('Runtime.enable')
const [w, h] = (process.env.VP || '1440x900').split('x').map(Number)
await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 })

for (const route of ROUTES) {
  await send('Page.navigate', { url: BASE + route })
  await sleep(2600)
  for (let k = 0; k < 3; k++) {
    await send('Runtime.evaluate', {
      expression: `(() => { const b=[...document.querySelectorAll('button')].find(x=>/跳过|游客直接进入|直接进入/.test(x.textContent)); if(b) b.click(); })()`,
    })
    await sleep(600)
  }
  // 滚动到底把懒加载图片带出来，再回顶
  await send('Runtime.evaluate', { expression: 'window.scrollTo(0, document.body.scrollHeight)' })
  await sleep(1600)
  await send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' })
  await sleep(800)
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
  const name = route.replace(/[\/?=&#]/g, '_') || 'home'
  const file = `${OUT}/full-${w}-${name}.png`
  if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
  console.log('saved', file)
}
ws.close()
p.kill()
process.exit(0)
