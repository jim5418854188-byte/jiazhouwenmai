import { useEffect, useRef, useState } from 'react'
import {
  Sun, Moon, Sunrise, Clock3, Sprout, Waves, Leaf, Snowflake, ChevronDown, Check,
} from 'lucide-react'
import './AppearanceSwitch.css'
import {
  CLOCK_HINT, MODES, SEASONS,
  applyMode, applySeason, modeMeta, readMode, readSeasonPref,
  resolveMode, seasonByMonth, seasonMeta,
} from '../utils/season'

const MODE_ICONS = { sun: Sun, moon: Moon, auto: Sunrise }
// 四季图标取左右对称的一组，圆形按钮里不会显得歪
const SEASON_ICONS = { sprout: Sprout, waves: Waves, leaf: Leaf, snow: Snowflake }

/**
 * 外观开关：明暗 + 四季，合在一个面板里。
 * - 明暗：明亮（四季配色）/ 暗色（夜阑墨金）/ 自动（6:30–18:30 跟着钟点走）；
 * - 季节：跟随时间（按月份）/ 春夏秋冬手动固定。
 * - 桌面是胶囊（模式图标 + 当前季节字），手机是 34px 圆形图标钮；
 *   两边点开同一个面板，选完不收起，方便连着把两样都调好。
 * 颜色见 src/styles/seasons.css，暗色结构补丁见 src/styles/modes.css，
 * 飘落层 SeasonFall 监听 jz-season-sync 自动换形状。
 */
export default function AppearanceSwitch({ compact = false }) {
  const [mode, setMode] = useState(readMode)
  const [seasonPref, setSeasonPref] = useState(readSeasonPref)
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)

  const resolved = resolveMode(mode)
  const night = resolved === 'dark'
  const ModeIcon = MODE_ICONS[modeMeta(mode).icon] || Sun
  const seasonId = seasonPref === 'auto' ? seasonByMonth() : seasonPref
  const meta = seasonMeta(seasonId)

  // 同页另一个实例（桌面/手机外壳）或自动时钟改了状态时保持同步
  useEffect(() => {
    const onMode = () => setMode(readMode())
    const onSeason = () => setSeasonPref(readSeasonPref())
    window.addEventListener('jz-mode-sync', onMode)
    window.addEventListener('jz-season-sync', onSeason)
    return () => {
      window.removeEventListener('jz-mode-sync', onMode)
      window.removeEventListener('jz-season-sync', onSeason)
    }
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

  const modeName = mode === 'auto' ? '自动' : night ? '暗色' : '明亮'
  const label = `外观：${meta.name} · ${modeName}`

  return (
    <div className={'ap' + (compact ? ' ap-compact' : '')} ref={boxRef}>
      <button
        type="button"
        className={'ap-btn' + (compact ? ' ap-btn-icon' : '') + (open ? ' open' : '')}
        onClick={() => setOpen((v) => !v)}
        aria-label={`${label}，点击调整明暗与季节`}
        aria-expanded={open}
        title={label}
      >
        <ModeIcon size={compact ? 18 : 15} strokeWidth={1.8} />
        {!compact && <span className="ap-btn-txt">{meta.name}</span>}
        {!compact && <ChevronDown size={12} className="ap-caret" />}
      </button>

      {open && (
        <div className="ap-pop" role="dialog" aria-label="外观设置">
          <div className="ap-sec">
            <div className="ap-head">
              明暗
              <i>{night ? '当前暗色' : '当前明亮'}</i>
            </div>
            <div className="ap-seg" role="group" aria-label="明暗模式">
              {MODES.map((m) => {
                const Icon = MODE_ICONS[m.icon] || Sun
                const on = mode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={on}
                    className={'ap-segbtn' + (on ? ' on' : '')}
                    onClick={() => applyMode(m.id)}
                    title={`${m.name} · ${m.hint}`}
                  >
                    <Icon size={16} strokeWidth={1.7} />
                    <b>{m.name}</b>
                  </button>
                )
              })}
            </div>
            <p className="ap-note">
              {mode === 'auto' ? `自动：${CLOCK_HINT}` : '已固定，不随时间变化'}
            </p>
          </div>

          <div className="ap-sec">
            <div className="ap-head">
              季节
              <i>{seasonPref === 'auto' ? `跟随月份 · ${meta.name}` : '已固定'}</i>
            </div>

            <button
              type="button"
              role="menuitemradio"
              aria-checked={seasonPref === 'auto'}
              className={'ap-row' + (seasonPref === 'auto' ? ' on' : '')}
              onClick={() => applySeason('auto')}
            >
              <span className="ap-ic"><Clock3 size={16} strokeWidth={1.8} /></span>
              <span className="ap-txt">
                <b>跟随时间</b>
                <i>按月份自动换季</i>
              </span>
              {seasonPref === 'auto' && <Check size={14} strokeWidth={2.2} className="ap-check" />}
            </button>

            {SEASONS.map((s) => {
              const Icon = SEASON_ICONS[s.icon] || Leaf
              const on = seasonPref === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={on}
                  className={'ap-row' + (on ? ' on' : '')}
                  onClick={() => applySeason(s.id)}
                >
                  <span className="ap-ic"><Icon size={16} strokeWidth={1.8} /></span>
                  <span className="ap-txt">
                    <b>{s.name} · {s.title}</b>
                    <i>{s.hint}</i>
                  </span>
                  {on && <Check size={14} strokeWidth={2.2} className="ap-check" />}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
