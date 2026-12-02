// 真后端联调实测：资源库条数、AI 状态、智能体真实问答
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const BASE = process.env.BASE || 'http://localhost:8788'
const PORT = 9400 + Math.floor(Math.random() * 50)
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const p = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + process.env.TEMP + '/edge-cdp-ai' + PORT,
  '--hide-scrollbars', '--no-first-run', '--disable-gpu', 'about:blank',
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
const errors = []
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(String(m.params.exceptionDetails?.exception?.description || '').slice(0, 160))
}
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })) })
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  return r.result?.result?.value
}

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

const skipGate = async () => {
  for (let k = 0; k < 3; k++) {
    await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/跳过|游客直接进入|直接进入/.test(x.textContent)); if(b) b.click(); return !!b })()`)
    await sleep(600)
  }
}

const report = {}

// 1. 资源库：条数是否来自真实接口
await send('Page.navigate', { url: BASE + '/library' })
await sleep(3200)
await skipGate()
await sleep(1200)
report.library = await evaluate(`(() => {
  const h = document.querySelector('.pv-sec')?.textContent || '';
  return { heading: h.trim(), cards: document.querySelectorAll('.pv-card').length };
})()`)

// 2. 文化地图：点位数量
await send('Page.navigate', { url: BASE + '/map' })
await sleep(3000)
await skipGate()
report.map = await evaluate(`(() => ({
  markers: document.querySelectorAll('.leaflet-marker-icon').length,
  counties: document.querySelectorAll('.map-county').length
}))()`)

// 3. 智能体：状态 + 真实问答
await send('Page.navigate', { url: BASE + '/ai' })
await sleep(3000)
await skipGate()
report.aiStatus = await evaluate(`(() => (document.querySelector('.pv-srcbox')?.textContent || '').replace(/\\s+/g,' ').slice(0,120))()`)

await evaluate(`(() => {
  const ta = document.querySelector('.ai-input textarea, .ai-input input, textarea');
  if (!ta) return 'no-input';
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  setter.call(ta, '夹江竹纸为什么被称为贡纸？');
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  return 'ok';
})()`)
await sleep(500)
await evaluate(`(() => {
  const ta = document.querySelector('.ai-input textarea, textarea');
  const form = ta?.closest('form');
  if (form) { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); return 'form'; }
  const btn = [...document.querySelectorAll('.ai-input button, button')].find(b => b.querySelector('svg'));
  if (btn) { btn.click(); return 'btn'; }
  return 'none';
})()`)
await sleep(14000)

report.aiChat = await evaluate(`(() => {
  const msgs = [...document.querySelectorAll('.pv-msg')];
  const last = msgs[msgs.length - 1];
  return {
    count: msgs.length,
    roles: msgs.map(m => m.className.replace('pv-msg','').trim()),
    text: (last?.textContent || '').replace(/\\s+/g,' ').slice(0, 220),
  };
})()`)

report.errors = errors.slice(0, 3)
console.log(JSON.stringify(report, null, 2))

const shot = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync('docs/shots-v8/ai-real.png', Buffer.from(shot.result.data, 'base64'))

ws.close(); p.kill(); process.exit(0)
