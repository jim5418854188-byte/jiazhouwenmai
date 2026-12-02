// 落樱层行为校验：动没动 / 挡不挡点击 / 有没有横向溢出
// 用法：BASE=http://localhost:8788 node scripts/check-petals.mjs
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const BASE = process.env.BASE || 'http://localhost:8788'
const PORT = 9400 + Math.floor(Math.random() * 40)
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const p = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + process.env.TEMP + '/edge-petal-' + PORT,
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
const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  return r.result?.result?.value
}

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: BASE + '/' })
await sleep(3000)
for (let k = 0; k < 3; k++) {
  await evalJs(`(() => { const b=[...document.querySelectorAll('button')].find(x=>/跳过|游客直接进入|直接进入/.test(x.textContent)); if(b) b.click(); })()`)
  await sleep(600)
}

const count = await evalJs(`document.querySelectorAll('.pf-petal').length`)
const first = await evalJs(`(() => {
  const el = document.querySelector('.pf-petal')
  const s = getComputedStyle(el)
  return { transform: s.transform, opacity: s.opacity, anim: s.animationName, dur: s.animationDuration }
})()`)
await sleep(1200)
const second = await evalJs(`getComputedStyle(document.querySelector('.pf-petal')).transform`)

// 命中最上层元素：花瓣中心点、以及首屏标题中心点，都不应该命中 .pf-petal
const hit = await evalJs(`(() => {
  const petal = document.querySelector('.pf-petal')
  const r = petal.getBoundingClientRect()
  const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2)
  const atPetal = document.elementFromPoint(cx, cy)
  const title = document.querySelector('.pv-title, .hm-hero-text h1')
  let atTitle = null
  if (title) { const t = title.getBoundingClientRect(); atTitle = document.elementFromPoint(Math.round(t.left + t.width/2), Math.round(t.top + t.height/2)) }
  return {
    petalRect: [cx, cy],
    atPetalTag: atPetal ? atPetal.tagName + '.' + (atPetal.className || '') : null,
    atPetalIsPetal: !!(atPetal && atPetal.classList.contains('pf-petal')),
    atTitleTag: atTitle ? atTitle.tagName + '.' + (atTitle.className || '') : null,
    atTitleIsPetal: !!(atTitle && atTitle.classList.contains('pf-petal')),
  }
})()`)

const overflow = await evalJs(`({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })`)

console.log('花瓣数量        ', count)
console.log('第一个花瓣 animation', first.anim, first.dur, '| opacity', first.opacity)
console.log('1.2s 后 transform 变化', first.transform !== second ? '是（动画在跑）' : '否（没动）')
console.log('花瓣中心命中元素', hit.atPetalTag, '| 是花瓣本身?', hit.atPetalIsPetal)
console.log('标题中心命中元素', hit.atTitleTag, '| 是花瓣本身?', hit.atTitleIsPetal)
console.log('横向溢出        ', overflow.sw, 'vs', overflow.cw, overflow.sw > overflow.cw ? '有溢出' : '无溢出')

// 减少动效偏好下应当不渲染视觉
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
await sleep(500)
const rm = await evalJs(`(() => { const el=document.querySelector('.pf-petal'); const s=getComputedStyle(el); return { anim: s.animationName, opacity: s.opacity } })()`)
console.log('减少动效模式下  animation', rm.anim, '| opacity', rm.opacity)

ws.close(); p.kill(); process.exit(0)
