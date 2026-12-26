import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarDays, ArrowUpRight, ShieldCheck, MapPin, Camera, CloudDownload, Laptop,
} from 'lucide-react'
import { dailyBoard } from '../utils/dailyBoard'
import { boardDate, initialBatch, nextBatch, rememberBatch, watchBoard } from '../utils/boardRefresh'
import { daily } from '../api/client'
import DailyFood from './DailyFood'
import './DailyBoard.css'

const time = (iso) => new Date(iso).toLocaleTimeString('zh-CN', {
  timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false,
})

function useBoard(grid) {
  const [snapshot, setSnapshot] = useState(() => {
    const date = boardDate()
    return { data: dailyBoard(date, { batch: initialBatch(date) }), source: 'loading' }
  })
  const current = useRef(snapshot.data)
  const watcher = useRef(null)
  useEffect(() => {
    function show(data, status) {
      current.current = data
      rememberBatch(data)
      setSnapshot({ data, ...status })
    }
    watcher.current = watchBoard(async ({ date, reason, signal }) => {
      const reading = grid.current?.matches(':hover, :focus-within')
      const batch = nextBatch(current.current, date, reason, reading)
      setSnapshot((prev) => {
        if (prev.data.date !== date) return { data: dailyBoard(date), source: 'loading' }
        return reason === 'manual' || prev.pending ? { ...prev, pending: true } : prev
      })
      try {
        const request = AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(12_000)]) : signal
        const res = await daily.board(undefined, request, batch)
        const data = res?.board
        if (signal.aborted || date !== boardDate()) return
        if (data?.date !== date || data.batch !== batch || !Array.isArray(data.shops) || !data.shops.length ||
            !Array.isArray(data.spots) || !data.spots.length || !Array.isArray(data.checks)) {
          throw new Error('清单数据不完整')
        }
        show(data, { source: 'server', syncedAt: Date.now(), amapEnabled: !!res.amapEnabled })
      } catch {
        if (signal.aborted || date !== boardDate()) return
        if (current.current.date !== date || current.current.batch !== batch) {
          show(dailyBoard(date, { batch }), { source: 'local' })
        } else {
          rememberBatch(current.current)
          setSnapshot((prev) => ({ ...prev, source: prev.syncedAt ? 'stale' : 'local', pending: false }))
        }
      }
    })
    return () => watcher.current.stop()
  }, [grid])
  return { ...snapshot, refresh: () => watcher.current?.refresh() }
}

export default function DailyBoard() {
  const grid = useRef(null)
  const { data, source, syncedAt, amapEnabled, pending, refresh } = useBoard(grid)
  if (!data.spots.length && !data.shops.length) return null
  const pass = data.checks.filter((c) => c.ok).length
  const allPass = data.checks.length > 0 && pass === data.checks.length

  return (
    <section className="db">
      <div className="db-head">
        <div>
          <span className="db-kicker"><CalendarDays size={13} /> {data.date} {data.weekday} · {data.seasonName}</span>
          <h2>今日乐山清单</h2>
          <p>每天精选打卡地和乐山小店。想多看几家，点「换一批」。</p>
        </div>
        <div className="db-head-badges">
          <span className={'db-check' + (allPass ? ' ok' : '')}>
            <ShieldCheck size={13} /> {allPass ? '自检通过' : `自检 ${pass}/${data.checks.length}`}
          </span>
          <span className="db-source" role="status">
            {source === 'server'
              ? <><CloudDownload size={12} /> 清单同步于 {time(syncedAt)}</>
              : <><Laptop size={12} /> {source === 'loading' ? '正在同步'
                : source === 'stale' ? `同步失败 · 保留 ${time(syncedAt)} 清单` : '暂时离线 · 本地清单'}</>}
          </span>
        </div>
      </div>

      <div className="db-block">
        <div className="db-block-head">
          <h3><Camera size={15} /> 今日打卡</h3>
          <span>真实配图 · 带出处</span>
        </div>
        <div className="db-spots">
          {data.spots.map((s) => (
            <Link key={s.key || s.id} to={s.href} className="db-spot">
              <div className="db-img">
                <img src={s.image} alt={s.name} loading="lazy" />
                {s.seasonNote && <span className="db-season">{s.seasonNote}</span>}
              </div>
              <div className="db-info">
                <b>{s.name}</b>
                <span className="db-place"><MapPin size={12} /> {s.countyName}{s.area ? ` · ${s.area}` : ''}</span>
                <span className="db-meta">{s.meta}</span>
                <p>{s.desc}</p>
                <span className="db-src">{s.sourceName || '出处见详情'}</span>
                <span className="db-go">看详情 <ArrowUpRight size={12} /></span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      <DailyFood shops={data.shops} date={data.date} online={source === 'server'} amapEnabled={amapEnabled}
        gridRef={grid} batch={data.batch} poolSize={data.poolSize} directoryCount={data.directoryCount}
        pending={pending} onRefresh={refresh} />
    </section>
  )
}
