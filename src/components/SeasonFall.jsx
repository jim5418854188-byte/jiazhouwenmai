import { useEffect, useState } from 'react'
import './SeasonFall.css'
import { readSeason } from '../utils/season'

// 四季飘落层：春樱瓣 / 夏萤火 / 秋落叶 / 冬细雪。
// 固定全屏、纯装饰，pointer-events: none，不拦截任何点击（层级同原落樱层 z-index:5）。
// 位置参数写成固定数组而不是随机数——重渲染不抖动、截图回归可复现。
const SEEDS = [
  { left: '3%', size: 12, dur: 16, delay: 0, sway: 30, rot: 520, tone: 0 },
  { left: '9%', size: 8, dur: 21, delay: 6.5, sway: -26, rot: 480, tone: 2 },
  { left: '15%', size: 14, dur: 14, delay: 11, sway: 34, rot: 600, tone: 1 },
  { left: '21%', size: 9, dur: 19, delay: 2.5, sway: -30, rot: 540, tone: 0 },
  { left: '27%', size: 11, dur: 17, delay: 8, sway: 24, rot: 460, tone: 3 },
  { left: '33%', size: 7, dur: 23, delay: 4, sway: -34, rot: 640, tone: 2 },
  { left: '39%', size: 13, dur: 15, delay: 13, sway: 28, rot: 520, tone: 1 },
  { left: '45%', size: 10, dur: 18, delay: 1, sway: -22, rot: 500, tone: 0 },
  { left: '51%', size: 8, dur: 20, delay: 9.5, sway: 32, rot: 580, tone: 2 },
  { left: '57%', size: 12, dur: 16, delay: 5.5, sway: -28, rot: 460, tone: 1 },
  { left: '63%', size: 9, dur: 22, delay: 15, sway: 26, rot: 620, tone: 3 },
  { left: '69%', size: 14, dur: 14, delay: 3, sway: -36, rot: 540, tone: 0 },
  { left: '75%', size: 8, dur: 19, delay: 10.5, sway: 22, rot: 480, tone: 2 },
  { left: '81%', size: 11, dur: 17, delay: 7, sway: -24, rot: 560, tone: 1 },
  { left: '87%', size: 9, dur: 21, delay: 12.5, sway: 30, rot: 520, tone: 0 },
  { left: '93%', size: 13, dur: 15, delay: 4.5, sway: -30, rot: 600, tone: 3 },
  { left: '6%', size: 10, dur: 18, delay: 16, sway: 20, rot: 500, tone: 2 },
  { left: '24%', size: 8, dur: 24, delay: 14, sway: -32, rot: 580, tone: 1 },
  { left: '36%', size: 12, dur: 15, delay: 18, sway: 34, rot: 460, tone: 0 },
  { left: '48%', size: 7, dur: 20, delay: 17, sway: -20, rot: 620, tone: 3 },
  { left: '60%', size: 11, dur: 16, delay: 19, sway: 28, rot: 540, tone: 2 },
  { left: '72%', size: 9, dur: 22, delay: 20, sway: -26, rot: 480, tone: 1 },
  { left: '84%', size: 13, dur: 14, delay: 21, sway: 32, rot: 580, tone: 0 },
  { left: '96%', size: 8, dur: 19, delay: 22, sway: -24, rot: 520, tone: 2 },
  { left: '18%', size: 11, dur: 17, delay: 23, sway: 26, rot: 560, tone: 3 },
  { left: '66%', size: 10, dur: 20, delay: 24, sway: -28, rot: 500, tone: 0 },
  { left: '12%', size: 13, dur: 15, delay: 26, sway: 32, rot: 580, tone: 2 },
  { left: '30%', size: 8, dur: 22, delay: 27, sway: -22, rot: 460, tone: 0 },
  { left: '54%', size: 12, dur: 16, delay: 28, sway: 30, rot: 620, tone: 3 },
  { left: '78%', size: 9, dur: 19, delay: 29, sway: -26, rot: 520, tone: 1 },
  { left: '42%', size: 14, dur: 14, delay: 31, sway: 36, rot: 560, tone: 2 },
  { left: '90%', size: 10, dur: 21, delay: 32, sway: -30, rot: 600, tone: 0 },
]

// 每季：形状类名 + 尺寸/时长/摆幅/自转系数 + 四档颜色。
// 系数让同一组种子在四季表现不同：雪慢而小、落叶快而摆得开、萤火小而飘。
const KINDS = {
  spring: {
    cls: 'sf-petal',
    size: 1.18, dur: 1, sway: 1, rot: 1,
    tones: [
      'rgba(242, 160, 181, 0.90)',   // 樱粉 #F2A0B5
      'rgba(247, 185, 201, 0.82)',
      'rgba(251, 208, 218, 0.78)',
      'rgba(226, 132, 157, 0.76)',
    ],
  },
  summer: {
    cls: 'sf-ember',
    size: 0.78, dur: 1.65, sway: 1.8, rot: 0.12,
    tones: [
      'rgba(255, 209, 102, 0.95)',   // 亮黄 #FFD166
      'rgba(255, 226, 155, 0.90)',
      'rgba(240, 188, 92, 0.86)',
      'rgba(126, 214, 204, 0.72)',   // 少量荷塘青，别太单一
    ],
  },
  autumn: {
    cls: 'sf-leaf',
    size: 1.3, dur: 0.82, sway: 1.5, rot: 1.35,
    tones: [
      'rgba(194, 94, 46, 0.90)',     // 焦糖橙 #C25E2E
      'rgba(232, 176, 75, 0.88)',    // 金黄 #E8B04B
      'rgba(168, 64, 30, 0.86)',     // 赭红 #A8401E
      'rgba(217, 138, 43, 0.84)',    // 稻金
    ],
  },
  winter: {
    cls: 'sf-snow',
    size: 1, dur: 1.85, sway: 0.75, rot: 0.45,
    solid: false,   // 雪不铺纯色块：靠背景渐变（雪点）与内联 SVG（结晶）
    // 四分之一是能看清六角的结晶（给大一点），其余是失焦的小雪点
    variant: (i) => (i % 4 === 0
      ? { cls: ' sf-crystal', scale: 1.55, min: 13 }
      : { cls: ' sf-dot', scale: 0.72 }),
    tones: [
      'rgba(255, 255, 255, 0.96)',
      'rgba(240, 246, 252, 0.92)',
      'rgba(255, 255, 255, 0.88)',
      'rgba(214, 228, 242, 0.90)',   // 冰蓝 #6B8CAE 的淡染
    ],
  },
}

export default function SeasonFall({ count = 32 }) {
  const [season, setSeason] = useState(readSeason)

  useEffect(() => {
    const onSync = (e) => setSeason(e.detail)
    window.addEventListener('jz-season-sync', onSync)
    return () => window.removeEventListener('jz-season-sync', onSync)
  }, [])

  const kind = KINDS[season] || KINDS.spring
  const list = SEEDS.slice(0, Math.max(0, count))

  return (
    <div className="season-fall" aria-hidden="true">
      {list.map((p, i) => {
        const v = kind.variant ? kind.variant(i) : null
        const size = Math.max(v?.min || 4, Math.round(p.size * kind.size * (v ? v.scale : 1)))
        const tone = kind.tones[p.tone % kind.tones.length]
        return (
          <span
            key={i}
            className={kind.cls + (v ? v.cls : '') + (i % 7 === 3 ? ' sf-far' : '')}
            style={{
              left: p.left,
              width: size,
              height: size,
              color: tone,
              // 花瓣/落叶/萤火是实心色块；雪花改由背景图形自己带色
              backgroundColor: kind.solid === false ? undefined : tone,
              '--sf-dur': (p.dur * kind.dur).toFixed(2) + 's',
              // 负的起始偏移＝动画直接从半途开始，一进首页整屏已经在飘
              '--sf-start': (p.delay - p.dur * kind.dur).toFixed(2) + 's',
              '--sf-sway': Math.round(p.sway * kind.sway) + 'px',
              '--sf-rot': Math.round(p.rot * kind.rot) + 'deg',
            }}
          />
        )
      })}
    </div>
  )
}
