import { useEffect, useRef, useState } from 'react'
import { Download, X, Sparkles } from 'lucide-react'
import QRCode from 'qrcode'
import './StudyPoster.css'

const W = 750
const H = 1180

// 竖排标题竖线网格：给海报铺一层宣纸质感
function drawPaper(ctx) {
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#f8f3e7')
  g.addColorStop(0.5, '#f3ecdb')
  g.addColorStop(1, '#efe6d2')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  // 纸纹噪点
  ctx.save()
  ctx.globalAlpha = 0.05
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * W
    const y = Math.random() * H
    const r = Math.random() * 1.6
    ctx.fillStyle = Math.random() > 0.5 ? '#8a7a55' : '#ffffff'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// 红色印章
function drawSeal(ctx, x, y, size, text, small) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = '#a8372c'
  ctx.strokeStyle = '#a8372c'
  ctx.lineWidth = 4
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(-size / 2, -size / 2, size, size, 8)
  else ctx.rect(-size / 2, -size / 2, size, size)
  ctx.stroke()
  ctx.fillStyle = '#a8372c'
  ctx.globalAlpha = 0.12
  ctx.fill()
  ctx.globalAlpha = 1

  ctx.fillStyle = '#a8372c'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const chars = [...text]
  if (chars.length <= 2) {
    ctx.font = `600 ${Math.round(size * 0.42)}px "Songti SC", "SimSun", serif`
    chars.forEach((c, i) => {
      ctx.fillText(c, 0, (i - (chars.length - 1) / 2) * size * 0.46)
    })
  } else {
    // 四字印章按田字格排布
    ctx.font = `600 ${Math.round(size * 0.36)}px "Songti SC", "SimSun", serif`
    const q = size * 0.25
    chars.slice(0, 4).forEach((c, i) => {
      const cx = (i % 2 === 0 ? -q : q)
      const cy = (i < 2 ? -q : q)
      ctx.fillText(c, cx, cy)
    })
  }
  if (small) {
    ctx.font = `400 ${Math.round(size * 0.16)}px sans-serif`
    ctx.fillStyle = '#a8372c'
    ctx.fillText(small, 0, size * 0.72)
  }
  ctx.restore()
}

export default function StudyPoster({ route, countyName, visited, stops, score, quizTotal, tested, onClose }) {
  const ref = useRef(null)
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    const dateText = `${d.getFullYear()} 年 ${p(d.getMonth() + 1)} 月 ${p(d.getDate())} 日`

    const cv = ref.current
    if (!cv) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    cv.width = W * dpr
    cv.height = H * dpr
    const ctx = cv.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    drawPaper(ctx)

    // 外框
    ctx.strokeStyle = '#c9a961'
    ctx.lineWidth = 2
    ctx.strokeRect(26, 26, W - 52, H - 52)
    ctx.strokeStyle = 'rgba(169,55,44,0.35)'
    ctx.lineWidth = 1
    ctx.strokeRect(34, 34, W - 68, H - 68)

    const CX = W / 2
    let y = 118

    // 顶部题头
    ctx.textAlign = 'center'
    ctx.fillStyle = '#8a6f2a'
    ctx.font = '400 20px "Songti SC", "SimSun", serif'
    ctx.fillText('嘉 州 文 脉 · 乡 土 研 学', CX, y)

    y += 58
    ctx.fillStyle = '#222d31'
    ctx.font = '600 52px "Songti SC", "SimSun", serif'
    const title = route.name.length > 12 ? route.name.slice(0, 12) + '…' : route.name
    ctx.fillText(title, CX, y)

    y += 34
    ctx.fillStyle = '#6b7a72'
    ctx.font = '400 19px "Songti SC", "SimSun", serif'
    ctx.fillText(`${countyName} · ${route.theme} · ${route.duration}`, CX, y)

    // 分隔
    y += 34
    ctx.strokeStyle = '#c9a961'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(CX - 120, y)
    ctx.lineTo(CX + 120, y)
    ctx.stroke()

    // 正文区：研学档案
    y += 62
    ctx.textAlign = 'left'
    const LEFT = 92
    ctx.fillStyle = '#8a6f2a'
    ctx.font = '400 17px "Songti SC", "SimSun", serif'
    ctx.fillText('研 学 档 案', LEFT, y)

    // 三项数据
    y += 56
    const cells = [
      { k: '走读站点', v: `${visited}`, u: `/ ${stops} 站` },
      { k: '知识测验', v: tested ? `${score}` : '—', u: `/ ${quizTotal} 题` },
      { k: '研学时长', v: `${Math.round(route.stops.reduce((a, s) => a + (s.minutes || 0), 0) / 60 * 10) / 10}`, u: ' 小时' },
    ]
    const cw = (W - LEFT * 2) / 3
    cells.forEach((c, i) => {
      const cx = LEFT + cw * i + 8
      ctx.textAlign = 'left'
      ctx.fillStyle = '#6b7a72'
      ctx.font = '400 15px "Songti SC", "SimSun", serif'
      ctx.fillText(c.k, cx, y - 30)
      ctx.fillStyle = '#222d31'
      ctx.font = '600 40px "Songti SC", "SimSun", serif'
      ctx.fillText(c.v, cx, y + 4)
      ctx.fillStyle = '#8b8b7e'
      ctx.font = '400 14px "Songti SC", "SimSun", serif'
      ctx.fillText(c.u, cx + 44, y + 4)
    })

    // 站点清单
    y += 68
    ctx.fillStyle = '#8a6f2a'
    ctx.font = '400 17px "Songti SC", "SimSun", serif'
    ctx.fillText('行 程 站 点', LEFT, y)

    y += 30
    ctx.font = '400 16px "Songti SC", "SimSun", serif'
    const colW = (W - LEFT * 2) / 2
    route.stops.forEach((s, i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      const x = LEFT + col * colW
      const yy = y + row * 34
      const done = s.order <= visited
      ctx.fillStyle = done ? '#a8372c' : '#b9b3a2'
      ctx.font = `600 15px "Songti SC", "SimSun", serif`
      ctx.fillText(`${String(s.order).padStart(2, '0')}`, x, yy)
      ctx.fillStyle = done ? '#2a2f2c' : '#a8a296'
      ctx.font = '400 15px "Songti SC", "SimSun", serif'
      const nm = s.name.length > 9 ? s.name.slice(0, 9) + '…' : s.name
      ctx.fillText(nm, x + 30, yy)
      if (done) {
        ctx.strokeStyle = '#a8372c'
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.moveTo(x + 30, yy + 6)
        ctx.lineTo(x + 30 + ctx.measureText(nm).width, yy + 6)
        ctx.stroke()
      }
    })

    // 研学寄语
    y += Math.ceil(route.stops.length / 2) * 34 + 46
    ctx.textAlign = 'center'
    ctx.fillStyle = '#4b534f'
    ctx.font = '400 17px "Songti SC", "SimSun", serif'
    const motto = visited === stops
      ? '此行功成，文脉在足下，乡土在心中。'
      : '行至半程，山河已入怀；未至之站，且待来日。'
    ctx.fillText(motto, CX, y)

    // 底部
    ctx.textAlign = 'center'
    ctx.fillStyle = '#8b8b7e'
    ctx.font = '400 14px "Songti SC", "SimSun", serif'
    ctx.fillText(`资料出处：${route.sourceName}`, CX, H - 132)
    ctx.fillStyle = '#6b7a72'
    ctx.font = '400 15px "Songti SC", "SimSun", serif'
    ctx.fillText(`乐山乡土文化智能数字地图平台 · ${dateText}`, CX, H - 100)

    // 印章
    drawSeal(ctx, W - 116, H - 156, 96, '嘉州文脉')

    // 底部二维码：扫码重走此线
    const link = `${window.location.origin}/study?route=${route.id}`
    const finish = () => {
      try {
        setUrl(cv.toDataURL('image/png'))
      } catch {
        setErr('当前浏览器不支持图片导出，可长按海报保存。')
      }
    }
    const qrSize = 104
    const qrX = 92
    const qrY = H - 152
    QRCode.toDataURL(link, { margin: 1, width: 240, color: { dark: '#222d31', light: '#ffffff' } })
      .then((dataUrl) => {
        const img = new Image()
        img.onload = () => {
          ctx.drawImage(img, qrX, qrY, qrSize, qrSize)
          ctx.fillStyle = '#6b7a72'
          ctx.font = '400 12px "Songti SC", "SimSun", serif'
          ctx.textAlign = 'left'
          ctx.fillText('扫码重走此线', qrX, qrY + qrSize + 16)
          finish()
        }
        img.onerror = finish
        img.src = dataUrl
      })
      .catch(finish)
  }, [route, countyName, visited, stops, score, quizTotal, tested])

  const download = () => {
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = `嘉州文脉研学-${route.name}.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  return (
    <div className="poster-mask" onClick={onClose}>
      <div className="poster-box" onClick={(e) => e.stopPropagation()}>
        <div className="poster-top">
          <span><Sparkles size={15} /> 研学成果海报</span>
          <button className="poster-close" onClick={onClose} aria-label="关闭"><X size={18} /></button>
        </div>
        <canvas ref={ref} className="poster-canvas" style={{ width: W / 2, height: H / 2 }} />
        <div className="poster-actions">
          <button className="poster-btn primary" onClick={download} disabled={!url}>
            <Download size={15} /> 下载海报
          </button>
          <span className="poster-tip">也可在手机上长按图片保存 · 完成后记得把任务卡交回老师</span>
        </div>
        {err && <p className="poster-err">{err}</p>}
      </div>
    </div>
  )
}
