import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ChevronRight, MapPin, Ticket, X, Compass, Utensils,
  Mountain, Sparkles, Quote, BookOpen,
} from 'lucide-react'
import counties from '../data/counties.json'
import relics from '../data/relics.json'
import { useCatalog } from '../api/catalog'
import './TravelPage.css'

const countyName = Object.fromEntries(counties.map((c) => [c.id, c.name]))

// 景点分类
const scenicTabs = [
  { id: 'all', label: '全部景点' },
  { id: '世界遗产', label: '世界遗产' },
  { id: '古镇古街', label: '古镇古街' },
  { id: '自然山水', label: '自然山水' },
  { id: '人文古迹', label: '人文古迹' },
  { id: '生态休闲', label: '生态休闲' },
  { id: '自然奇观', label: '自然奇观' },
  { id: '主题展馆', label: '主题展馆' },
]
// 美食分类
const foodTabs = [
  { id: 'all', label: '全部美食' },
  { id: '非遗美食', label: '非遗美食' },
  { id: '四大名串', label: '四大名串' },
  { id: '传统小吃', label: '传统小吃' },
  { id: '传统川菜', label: '传统川菜' },
  { id: '乡村私房菜', label: '乡村私房菜' },
  { id: '非遗特产', label: '非遗特产' },
]

function gradeClass(grade) {
  if (grade === '5A') return 'grade-5a'
  if (grade === '4A') return 'grade-4a'
  if (grade === '3A') return 'grade-3a'
  return 'grade-other'
}

// 详情模态框
function DetailModal({ item, kind, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <motion.div
      className="tv-modal-mask"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="tv-modal"
        initial={{ opacity: 0, y: 40, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.98 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="tv-modal-close" onClick={onClose} aria-label="关闭">
          <X size={20} />
        </button>

        <div className="tv-modal-hero">
          <img src={item.image} alt={item.name} />
          <div className="tv-modal-hero-mask" />
          <div className="tv-modal-hero-text">
            <span className={`tv-grade ${gradeClass(item.grade)}`}>
              {item.grade || item.category}
            </span>
            <h2>{item.name}</h2>
            <p className="tv-modal-loc">
              <MapPin size={14} /> {countyName[item.county] || ''}
            </p>
          </div>
        </div>

        <div className="tv-modal-body">
          {kind === 'scenic' ? (
            <>
              <div className="tv-modal-quick">
                <div>
                  <Ticket size={16} />
                  <div>
                    <span className="tv-modal-quick-k">门票</span>
                    <span className="tv-modal-quick-v">{item.ticket}</span>
                  </div>
                </div>
                <div>
                  <Sparkles size={16} />
                  <div>
                    <span className="tv-modal-quick-k">看点</span>
                    <span className="tv-modal-quick-v">{item.highlight}</span>
                  </div>
                </div>
              </div>
              <p className="tv-modal-desc">{item.desc}</p>
            </>
          ) : (
            <>
              <div className="tv-modal-quick">
                <div>
                  <Utensils size={16} />
                  <div>
                    <span className="tv-modal-quick-k">口味</span>
                    <span className="tv-modal-quick-v">{item.taste}</span>
                  </div>
                </div>
                <div>
                  <MapPin size={16} />
                  <div>
                    <span className="tv-modal-quick-k">所属</span>
                    <span className="tv-modal-quick-v">{item.category}</span>
                  </div>
                </div>
              </div>
              <p className="tv-modal-desc">{item.desc}</p>
            </>
          )}

          <div className="tv-modal-source">
            <BookOpen size={14} />
            {/^https?:\/\//.test(item.source) ? (
              <a href={item.source} target="_blank" rel="noreferrer">
                资料来源：{item.source}
              </a>
            ) : (
              <span>资料来源：{item.source}</span>
            )}
          </div>

          <div className="tv-modal-actions">
            <Link to="/map" className="tv-modal-btn">
              在地图上查看 <ChevronRight size={15} />
            </Link>
            <Link
              to="/ai"
              state={{
                agent: 'guide',
                question: kind === 'scenic'
                  ? `帮我讲讲「${item.name}」怎么玩，值得看什么`
                  : `帮我讲讲「${item.name}」这道乐山美食`,
                context: {
                  type: kind === 'scenic' ? 'scenic' : 'foods',
                  id: item.id,
                  name: item.name,
                  typeName: kind === 'scenic' ? '景点景区' : '乐山美食',
                },
              }}
              className="tv-modal-btn tv-modal-btn-ghost"
            >
              问文旅向导 <ChevronRight size={15} />
            </Link>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}

export default function TravelPage() {
  const [scenicTab, setScenicTab] = useState('all')
  const [foodTab, setFoodTab] = useState('all')
  const [selected, setSelected] = useState(null) // {item, kind}

  // 景点 / 美食：优先 API（含共建入库条目），失败回退本地 JSON
  const [scenic] = useCatalog('scenic')
  const [foods] = useCatalog('foods')

  // 统计条全部按数据实时计算，避免写死数字与数据脱节
  const stats = {
    scenic: scenic.length,
    aGrade: scenic.filter((s) => /\dA$/.test(s.grade)).length,
    foods: foods.length,
    world: relics.filter((r) => r.level.includes('世界')).length,
  }

  const filteredScenic = useMemo(() => {
    return scenicTab === 'all' ? scenic : scenic.filter((s) => s.category === scenicTab)
  }, [scenicTab, scenic])

  const filteredFoods = useMemo(() => {
    return foodTab === 'all' ? foods : foods.filter((f) => f.category === foodTab)
  }, [foodTab, foods])

  return (
    <div className="travel">
      {/* 页首 */}
      <section className="tv-hero">
        <div className="container">
          <motion.p className="tv-kicker"
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            山水可游 · 嘉州可尝
          </motion.p>
          <motion.h1 className="tv-h1"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1 }}
          >
            嘉州畅游
          </motion.h1>
          <motion.div className="title-ornament"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
          >
            <span>一城山水，满城烟火</span>
          </motion.div>
          <motion.p className="tv-lead"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4, duration: 0.7 }}
          >
            从峨眉金顶到三江大佛，从千年古镇到市井名串，
            这里是乐山的游玩攻略与美食地图。
          </motion.p>

          {/* 统计条 */}
          <motion.div className="tv-stats"
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.5 }}
          >
            <div className="tv-stat">
              <strong>{stats.scenic}</strong>
              <span>精选景点</span>
            </div>
            <div className="tv-stat">
              <strong>{stats.aGrade}</strong>
              <span>收录 A 级景区</span>
            </div>
            <div className="tv-stat">
              <strong>{stats.foods}</strong>
              <span>代表美食</span>
            </div>
            <div className="tv-stat">
              <strong>{stats.world}</strong>
              <span>世界级遗产</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 景点 */}
      <section className="tv-section">
        <div className="container">
          <motion.div className="tv-section-head"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <Compass size={22} className="tv-section-icon" />
            <div>
              <h2>游玩景点</h2>
              <p>世界遗产、古镇古街、自然山水，点击卡片查看完整攻略。</p>
            </div>
          </motion.div>

          {/* 筛选 */}
          <div className="tv-tabs">
            {scenicTabs.map((t) => (
              <button
                key={t.id}
                className={`tv-tab ${scenicTab === t.id ? 'active' : ''}`}
                onClick={() => setScenicTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* 网格 */}
          <motion.div layout className="tv-grid">
            <AnimatePresence mode="popLayout">
              {filteredScenic.map((s, i) => (
                <motion.button
                  key={s.id}
                  layout
                  className="tv-card"
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.45, delay: (i % 3) * 0.06 }}
                  onClick={() => setSelected({ item: s, kind: 'scenic' })}
                >
                  <div className="tv-card-img">
                    <img src={s.image} alt={s.name} loading="lazy" />
                    <span className={`tv-grade ${gradeClass(s.grade)}`}>{s.grade}</span>
                  </div>
                  <div className="tv-card-body">
                    <p className="tv-card-loc">
                      <MapPin size={12} /> {countyName[s.county]}
                    </p>
                    <h3>{s.name}</h3>
                    <p className="tv-card-hl">{s.highlight}</p>
                    <span className="tv-card-more">
                      查看攻略 <ChevronRight size={14} />
                    </span>
                  </div>
                </motion.button>
              ))}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {/* 美食 */}
      <section className="tv-section tv-section-food">
        <div className="container">
          <motion.div className="tv-section-head"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <Utensils size={22} className="tv-section-icon" />
            <div>
              <h2>乐山美食</h2>
              <p>世界美食之都，非遗名吃与市井小吃，一图尝遍嘉州味。</p>
            </div>
          </motion.div>

          <div className="tv-tabs">
            {foodTabs.map((t) => (
              <button
                key={t.id}
                className={`tv-tab ${foodTab === t.id ? 'active' : ''}`}
                onClick={() => setFoodTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <motion.div layout className="tv-grid">
            <AnimatePresence mode="popLayout">
              {filteredFoods.map((f, i) => (
                <motion.button
                  key={f.id}
                  layout
                  className="tv-card"
                  initial={{ opacity: 0, y: 28 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.45, delay: (i % 3) * 0.06 }}
                  onClick={() => setSelected({ item: f, kind: 'food' })}
                >
                  <div className="tv-card-img">
                    <img src={f.image} alt={f.name} loading="lazy" />
                    <span className="tv-grade tv-grade-food">{f.category}</span>
                  </div>
                  <div className="tv-card-body">
                    <p className="tv-card-loc">
                      <MapPin size={12} /> {countyName[f.county]}
                    </p>
                    <h3>{f.name}</h3>
                    <p className="tv-card-hl">{f.taste}</p>
                    <span className="tv-card-more">
                      查看介绍 <ChevronRight size={14} />
                    </span>
                  </div>
                </motion.button>
              ))}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {/* 底部引导 */}
      <section className="tv-foot">
        <div className="container">
          <motion.div className="tv-foot-inner"
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <Quote size={26} className="tv-foot-quote" />
            <h2>不知道怎么安排行程？</h2>
            <p>让文旅向导智能体为你规划路线，或在嘉州舆图上自由探索。</p>
            <div className="tv-foot-actions">
              <Link to="/ai" className="tv-foot-btn">
                <Compass size={17} /> 问文旅向导
              </Link>
              <Link to="/map" className="tv-foot-btn tv-foot-btn-ghost">
                <Mountain size={17} /> 进入嘉州舆图
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      <AnimatePresence>
        {selected && (
          <DetailModal
            item={selected.item}
            kind={selected.kind}
            onClose={() => setSelected(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
