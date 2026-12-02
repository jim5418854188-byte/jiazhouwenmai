import './PetalFall.css'

// 落樱层：固定全屏、只做装饰，pointer-events: none，不拦截任何点击。
// 参数写成固定数组而不是随机生成——每次渲染位置一致，不会因为重渲染抖动，
// 也让截图回归可复现。count 控制片数（手机少一些，省电）。
const PETALS = [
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

// 四种粉：主樱粉、浅粉、暗粉点缀、近白的花心色。都带 alpha，浅色底也能看清。
const TONES = [
  'rgba(226, 138, 152, 0.88)',
  'rgba(240, 174, 184, 0.8)',
  'rgba(247, 205, 211, 0.78)',
  'rgba(205, 108, 126, 0.74)',
]

// 整体大小系数：改这一个数就能统一放大/缩小所有花瓣
const SCALE = 1.18

export default function PetalFall({ count = 32 }) {
  const list = PETALS.slice(0, Math.max(0, count))
  return (
    <div className="petal-fall" aria-hidden="true">
      {list.map((p, i) => (
        <span
          key={i}
          className={'pf-petal' + (i % 7 === 3 ? ' pf-far' : '')}
          style={{
            left: p.left,
            width: Math.round(p.size * SCALE),
            height: Math.round(p.size * SCALE),
            backgroundColor: TONES[p.tone],
            '--pf-dur': p.dur + 's',
            // 负的起始偏移＝动画直接从半途开始，首页一进来就有花瓣
            '--pf-start': (p.delay - p.dur) + 's',
            '--pf-sway': p.sway + 'px',
            '--pf-rot': p.rot + 'deg',
          }}
        />
      ))}
    </div>
  )
}
