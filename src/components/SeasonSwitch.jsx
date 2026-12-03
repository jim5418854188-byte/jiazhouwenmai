import { useEffect, useRef, useState } from 'react'
import { Sprout, Waves, Leaf, Snowflake, ChevronDown, Check } from 'lucide-react'
import './SeasonSwitch.css'
import { SEASONS, applySeason, readSeason, seasonMeta } from '../utils/season'

const ICONS = { sprout: Sprout, waves: Waves, leaf: Leaf, snow: Snowflake }

/**
 * 四季切换：春樱 / 夏萤 / 秋叶 / 冬雪，颜色与飘落物一起换。
 * - 桌面：顶栏胶囊按钮（图标 + 当前季节 + 箭头），点开四选一；
 * - 手机（compact）：34px 圆形图标按钮，同样点开四选一。
 * 选择写进 <html data-season>，颜色见 src/styles/seasons.css；
 * 飘落层 SeasonFall 监听 jz-season-sync 自动换形状。
 */
export default function SeasonSwitch({ compact = false }) {
  const [season, setSeason] = useState(readSeason)
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)
  const meta = seasonMeta(season)
  const MetaIcon = ICONS[meta.icon] || Leaf

  // 同页另一个实例（或外部脚本）改了季节时保持同步
  useEffect(() => {
    const onSync = (e) => setSeason(e.detail)
    window.addEventListener('jz-season-sync', onSync)
    return () => window.removeEventListener('jz-season-sync', onSync)
  }, [])

  // 点空白处 / Esc 收起
  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const pick = (id) => {
    applySeason(id)
    setSeason(id)
    setOpen(false)
  }

  return (
    <div className={'ss' + (compact ? ' ss-compact' : '')} ref={boxRef}>
      <button
        type="button"
        className={'ss-btn' + (compact ? ' ss-btn-icon' : '') + (open ? ' open' : '')}
        onClick={() => setOpen((v) => !v)}
        aria-label={`当前季节：${meta.name}（${meta.title}），点击切换`}
        aria-expanded={open}
        title={`当前：${meta.name} · ${meta.title}`}
      >
        <MetaIcon size={compact ? 18 : 15} strokeWidth={1.8} />
        {!compact && <span className="ss-btn-txt">{meta.name}</span>}
        {!compact && <ChevronDown size={12} className="ss-caret" />}
      </button>

      {open && (
        <div className="ss-pop" role="menu" aria-label="选择季节">
          <div className="ss-head">四季嘉州 · 换色也换景</div>
          {SEASONS.map((s) => {
            const Icon = ICONS[s.icon] || Leaf
            const on = s.id === season
            return (
              <button
                key={s.id}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                className={'ss-item' + (on ? ' on' : '')}
                onClick={() => pick(s.id)}
              >
                <span className="ss-ic"><Icon size={15} strokeWidth={1.8} /></span>
                <span className="ss-txt">
                  <b>{s.name} · {s.title}</b>
                  <i>{s.hint}</i>
                </span>
                {on && <Check size={14} strokeWidth={2.2} className="ss-check" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
