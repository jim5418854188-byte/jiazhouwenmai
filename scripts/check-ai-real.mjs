// 智能体真实问答实测（input + Enter/点击发送）
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const BASE = process.env.BASE || 'http://localhost:8788'
const PORT = 9500 + Math.floor(Math.random() * 40)
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const Q = process.env.Q || '夹江竹纸为什么被称为贡纸？'

const p = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + process.env.TEMP + '/edge-cdp-ai2-' + PORT,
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
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } }
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })) })
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: BASE + '/ai' })
await sleep(3000)
for (let k = 0; k < 3; k++) {
  await ev(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/跳过|游客直接进入|直接进入/.test(x.textContent)); if(b) b.click(); })()`)
  await sleep(600)
}

const filled = await ev(`(() => {
  const el = document.querySelector('.ai-input input');
  if (!el) return 'no-input';
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, ${JSON.stringify(Q)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  return el.value;
})()`)
await sleep(600)
const clicked = await ev(`(() => {
  const btn = document.querySelector('.ai-input button');
  if (!btn) return 'no-btn';
  if (btn.disabled) return 'disabled';
  btn.click();
  return 'clicked';
})()`)
await sleep(18000)
const out = await ev(`(() => {
  const msgs = [...document.querySelectorAll('.ai-messages > *, .pv-msg')];
  const texts = msgs.map(m => m.className + ' :: ' + (m.textContent||'').replace(/\\s+/g,' ').slice(0,180));
  return { n: msgs.length, texts: texts.slice(-3), refs: document.querySelectorAll('.ai-ref').length };
})()`)
console.log(JSON.stringify({ filled, clicked, out }, null, 2))
const shot = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync('docs/shots-v8/ai-answer.png', Buffer.from(shot.result.data, 'base64'))
ws.close(); p.kill(); process.exit(0)
