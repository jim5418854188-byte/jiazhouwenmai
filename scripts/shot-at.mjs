// 指定滚动位置的视口截图：node scripts/shot-at.mjs /study 1200 [width] [clickSelector]
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const BASE = process.env.BASE || 'http://localhost:5199'
const OUT = 'docs/shots-v8'
const PORT = 9335 + Math.floor(Math.random() * 40)
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const [route = '/', y = '0', wArg = '1440', clickSel = ''] = process.argv.slice(2)
const W = Number(wArg)
const H = W < 600 ? 812 : 900
mkdirSync(OUT, { recursive: true })

const p = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + process.env.TEMP + '/edge-cdp-a' + PORT,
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

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 600 })
// SEASON=spring|summer|autumn|winter：截图前把季节写进 localStorage，验证四季配色
const SEASON = process.env.SEASON || ''
if (SEASON) {
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try{localStorage.setItem('jz-season','${SEASON}')}catch(e){}`,
  })
}
// MODE=light|dark|auto：截图前把明暗写进 localStorage，验证明暗两套配色
const MODE = process.env.MODE || ''
if (MODE) {
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try{localStorage.setItem('jz-mode','${MODE}')}catch(e){}`,
  })
}
// TOKEN=xxx：注入登录态，用于截「登录后」才出现的界面（点评表单、我的页等）
const TOKEN = process.env.TOKEN || ''
if (TOKEN) {
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try{localStorage.setItem('jz-token',${JSON.stringify(TOKEN)})}catch(e){}`,
  })
}
await send('Page.navigate', { url: BASE + route })
await sleep(2600)
for (let k = 0; k < 3; k++) {
  await send('Runtime.evaluate', { expression: `(() => { const b=[...document.querySelectorAll('button')].find(x=>/跳过|游客直接进入|直接进入/.test(x.textContent)); if(b) b.click(); })()` })
  await sleep(600)
}
await send('Runtime.evaluate', { expression: `window.scrollTo(0, ${Number(y)})` })
await sleep(600)
if (clickSel) {
  const r = await send('Runtime.evaluate', { expression: `(() => { const b=document.querySelector('${clickSel}'); if(!b) return 'no-btn'; b.click(); return 'ok' })()`, returnByValue: true })
  console.log('click', clickSel, '→', r.result.result.value)
  await sleep(800)
}
await sleep(900)
const shot = await send('Page.captureScreenshot', { format: 'png' })
const name = `${W}-${route.replace(/[\/?=&#.]/g, '_')}-y${y}${clickSel ? '-click' : ''}${SEASON ? '-' + SEASON : ''}${MODE ? '-' + MODE : ''}.png`
writeFileSync(`${OUT}/${name}`, Buffer.from(shot.result.data, 'base64'))
console.log('saved', `${OUT}/${name}`)
ws.close(); p.kill(); process.exit(0)
