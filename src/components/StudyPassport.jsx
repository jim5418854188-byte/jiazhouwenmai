import { X, Award, MapPin, Route as RouteIcon, BookOpen, Sparkles } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import routes from '../data/routes.json'
import {
  getStats, getBadges, getLevel, readVisits,
} from '../utils/studyProgress'
import './StudyPassport.css'

export default function StudyPassport({ open, onClose }) {
  const stats = getStats()
  const badges = getBadges()
  const level = getLevel(stats.points)
  const visits = readVisits()
  const totalStops = routes.reduce((n, r) => n + (Array.isArray(r.stops) ? r.stops.length : 0), 0)
  const earnedCount = badges.filter((b) => b.earned).length
  const progress = level.next ? Math.min(100, Math.round((stats.points / level.next) * 100)) : 100

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="spp-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div className="spp-sheet" role="dialog" aria-label="研学护照"
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="spp-grab" />
            <button className="spp-close" onClick={onClose} aria-label="关闭"><X size={20} /></button>

            {/* 护照头：等级 + 积分 */}
            <div className="spp-hero">
              <div className="spp-seal"><Award size={30} /></div>
              <div className="spp-hero-text">
                <span className="spp-kicker">嘉州文脉 · 研学护照</span>
                <h2 className="spp-level">{level.name}</h2>
                <div className="spp-points"><Sparkles size={14} /> 累计 {stats.points} 积分</div>
              </div>
            </div>

            {/* 升级进度 */}
            <div className="spp-levelbar">
              <div className="spp-levelbar-top">
                <span>{level.next ? `距「${getLevel(level.next).name}」还差 ${level.next - stats.points} 分` : '已达最高等级'}</span>
                <span>{progress}%</span>
              </div>
              <div className="spp-track"><div className="spp-fill" style={{ width: progress + '%' }} /></div>
            </div>

            {/* 数据概览 */}
            <div className="spp-stats">
              <div className="spp-stat">
                <MapPin size={18} />
                <strong>{stats.visitedCount}<small> / {totalStops}</small></strong>
                <span>打卡站点</span>
              </div>
              <div className="spp-stat">
                <RouteIcon size={18} />
                <strong>{stats.doneCount}<small> / {routes.length}</small></strong>
                <span>完成路线</span>
              </div>
              <div className="spp-stat">
                <BookOpen size={18} />
                <strong>{stats.answeredQuizzes}</strong>
                <span>测验次数</span>
              </div>
              <div className="spp-stat">
                <Award size={18} />
                <strong>{earnedCount}<small> / {badges.length}</small></strong>
                <span>获得勋章</span>
              </div>
            </div>

            {/* 勋章墙 */}
            <div className="spp-section">
              <h3 className="spp-sec-title"><Award size={16} /> 勋章墙 <em>真实达成才点亮</em></h3>
              <div className="spp-badges">
                {badges.map((b) => (
                  <div key={b.id} className={'spp-badge' + (b.earned ? ' on' : '')} title={b.desc}>
                    <span className="spp-badge-icon">{b.icon}</span>
                    <strong>{b.name}</strong>
                    <small>{b.desc}</small>
                  </div>
                ))}
              </div>
            </div>

            {/* 已走路线进度 */}
            <div className="spp-section">
              <h3 className="spp-sec-title"><RouteIcon size={16} /> 路线进度</h3>
              <div className="spp-routes">
                {routes.map((r) => {
                  const done = Array.isArray(visits[r.id]) ? visits[r.id].length : 0
                  const total = Array.isArray(r.stops) ? r.stops.length : 0
                  const pct = total ? Math.round((done / total) * 100) : 0
                  return (
                    <div key={r.id} className="spp-route-row">
                      <span className="spp-route-name">{r.name}</span>
                      <div className="spp-route-track"><div className="spp-route-fill" style={{ width: pct + '%' }} /></div>
                      <span className="spp-route-pct">{done}/{total}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <p className="spp-foot">所有记录保存在本机浏览器，换设备不会同步。研学手册可打印带走。</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
