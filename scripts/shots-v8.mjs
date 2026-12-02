// 双端视口实测：Edge headless + CDP。逐个路由截图并采集控制台错误与横向溢出。
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const BASE = process.env.BASE || 'http://localhost:5199'
const OUT = 'docs/shots-v8'
const PORT = 9333
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const ROUTES = [
  ['home', '/'],
  ['fengwu', '/fengwu'],
  ['map', '/map'],
  ['library', '/library'],
  ['study', '/study'],
  ['plan', '/plan'],
  ['search', '/search?q=竹纸'],
  ['ai', '/ai'],
  ['shops', '/shops'],
  ['circle', '/circle'],
  ['contribute', '/contribute'],
  ['profile', '/profile'],
  ['timeline', '/timeline'],
  ['county', '/county/emeishan'],
  ['detail', '/detail/relics/leshan-buddha'],
  ['spot', '/spot/foods/qiaojiao'],
  ['history', '/history/vyb5ez'],
]

const VIEWPORTS = [
  ['pc', 1440, 900],
  ['mb', 375, 812],
]

mkdirSync(OUT, { recursive: true })

const p = spawn(EDGE, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + process.env.TEMP + '/edge-cdp-jz8',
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
  } catch {
    /* 还没起来 */
  }
}
if (!target) {
  console.error('无法连接 CDP')
  p.kill()
  process.exit(1)
}

const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))

let id = 0
const pending = new Map()
const logs = []
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    logs.push('console: ' + msg.params.args.map((a) => a.value || a.description || '').join(' '))
  } else if (msg.method === 'Runtime.exceptionThrown') {
    logs.push('exception: ' + (msg.params.exceptionDetails?.exception?.description || ''))
  }
}

const send = (method, params = {}) =>
  new Promise((res) => {
    const mid = ++id
    pending.set(mid, res)
    ws.send(JSON.stringify({ id: mid, method, params }))
  })

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440, height: 900, deviceScaleFactor: 1, mobile: false,
})

const results = []

for (const [vpName, w, h] of VIEWPORTS) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: w, height: h, deviceScaleFactor: 1, mobile: vpName === 'mb',
  })
  for (const [name, path] of ROUTES) {
    logs.length = 0
    await send('Page.navigate', { url: BASE + path })
    await sleep(2600)

    // 进场门：跳过 → 游客直接进入（只在首次出现）
    await send('Runtime.evaluate', {
      expression: `(() => {
        const btn = [...document.querySelectorAll('button')].find(b => /跳过|游客|直接进入/.test(b.textContent));
        if (btn) btn.click();
        return true;
      })()`,
    })
    await sleep(700)
    await send('Runtime.evaluate', {
      expression: `(() => {
        const btn = [...document.querySelectorAll('button')].find(b => /游客直接进入|直接进入|跳过/.test(b.textContent));
        if (btn) btn.click();
        return true;
      })()`,
    })
    await sleep(1400)

    const m = await send('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const de = document.documentElement;
        const over = [];
        document.querySelectorAll('body *').forEach(el => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && (r.right > de.clientWidth + 2 || r.left < -2)) {
            over.push((el.tagName + '.' + (el.className || '')).slice(0, 80) + ' @' + Math.round(r.left) + '~' + Math.round(r.right));
          }
        });
        return {
          scrollW: de.scrollWidth,
          clientW: de.clientWidth,
          docH: document.body.scrollHeight,
          overflow: over.slice(0, 6),
          title: (document.querySelector('h2.pv-sec, h1, h2') || {}).textContent?.slice(0, 40) || '',
        };
      })()`,
    })

    const info = m.result?.result?.value || {}
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    const file = `${OUT}/${vpName}-${name}.png`
    if (shot.result?.data) writeFileSync(file, Buffer.from(shot.result.data, 'base64'))

    results.push({
      vp: vpName,
      route: name,
      title: (info.title || '').trim(),
      scrollW: info.scrollW,
      clientW: info.clientW,
      hOverflow: info.scrollW > info.clientW + 2,
      docH: info.docH,
      offenders: info.overflow || [],
      errors: logs.slice(0, 3),
      file,
    })
    console.log(
      `${vpName} ${name}  scrollW=${info.scrollW}/${info.clientW} h=${info.docH} ` +
        `${info.scrollW > info.clientW + 2 ? 'OVERFLOW ' + JSON.stringify((info.overflow || []).slice(0, 3)) : ''} ` +
        `${logs.length ? 'ERR:' + logs[0].slice(0, 90) : ''}`,
    )
  }
}

writeFileSync(`${OUT}/report.json`, JSON.stringify(results, null, 2))
console.log('\n报告：' + OUT + '/report.json')
ws.close()
p.kill()
process.exit(0)
