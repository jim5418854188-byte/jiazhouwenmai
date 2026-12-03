import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight, Search, Sparkles } from 'lucide-react'
import counties from '../data/counties.json'
import routes from '../data/routes.json'
import { useCatalog } from '../api/catalog'
import SeasonFall from '../components/SeasonFall'
import './HomeMobile.css'

const exampleQuestions = [
  '犍为文庙和其他文庙有什么不一样？',
  '夹江竹纸为什么在古代叫贡纸？',
  '沐川草龙是怎么编出来的？',
  '用三句话把乐山讲给外国朋友',
]

// 手机 12 宫格：预览版 mobile.html 的全功能入口
const quickEntries = [
  { ic: '◎', title: '数字地图', to: '/map' },
  { ic: '▤', title: '资源库', to: '/library' },
  { ic: '◉', title: '乡土研学', to: '/study' },
  { ic: '✦', title: '智能体', to: '/ai' },
  { ic: '✎', title: '活化方案', to: '/plan' },
  { ic: '⌂', title: '嘉州好店', to: '/shops' },
  { ic: '◈', title: '嘉州通史', to: '/timeline' },
  { ic: '⚑', title: '风物志', to: '/fengwu' },
  { ic: '◇', title: '全域检索', to: '/search' },
  { ic: '☷', title: '研学圈', to: '/circle' },
  { ic: '✉', title: '文脉共建', to: '/contribute' },
  { ic: '❖', title: '我的行程', to: '/profile' },
]

const recommend = [
  { src: '/images/buddha_raw.jpg', title: '乐山大佛', sub: '世界文化与自然双遗产', to: '/detail/scenic/leshan-buddha' },
  { src: '/images/zhuzhi.jpg', title: '夹江竹纸', sub: '国家级非遗 · 古法抄纸', to: '/detail/heritage/jiajiang-zhuzhi' },
  { src: '/images/train.jpg', title: '嘉阳小火车', sub: '工业活化石 · 蒸汽机车', to: '/detail/scenic/jiayang-train' },
  { src: '/images/caolong.jpg', title: '沐川草龙', sub: '国家级非遗 · 舞草龙', to: '/detail/heritage/muchuan-caolong' },
]

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.5, delay: i * 0.05, ease: 'easeOut' } }),
}

export default function HomeMobile() {
  const navigate = useNavigate()
  const [kw, setKw] = useState('')
  const [relics] = useCatalog('relics')
  const [heritage] = useCatalog('heritage')
  const stats = [
    { num: counties.length, label: '覆盖区县' },
    { num: relics.length, label: '文物古迹' },
    { num: heritage.length, label: '非遗项目' },
    { num: heritage.filter(h => h.level.includes('国家级')).length, label: '国家级非遗' },
    { num: routes.length, label: '研学路线' },
  ]
  const ask = (q) => navigate('/ai', { state: { question: q } })
  const find = (v) => {
    const s = (v ?? kw).trim()
    if (s) navigate('/search?q=' + encodeURIComponent(s))
  }

  return (
    <div className="hm">
      <SeasonFall count={20} />

      {/* 大图 hero：预览版 mobile.html 的沉浸式首屏 */}
      <section className="hm-hero">
        <img src="/images/buddha_raw.jpg" alt="乐山大佛" />
        <div className="hm-hero-mask" />
        <span className="hm-hero-badge">世界双遗产</span>
        <div className="hm-hero-text">
          <span className="hm-kicker">乡土文化智能数字地图</span>
          <h1>一图读尽<em>嘉州文脉</em></h1>
          <p>11 区县 · 真实出处 · 可查可学可走可共创</p>
        </div>
      </section>

      {/* 玻璃统计条 3+2 两行 */}
      <section className="hm-stats">
        {stats.map(s => (
          <div key={s.label} className="hm-stat">
            <span className="hm-stat-num">{s.num}</span>
            <span className="hm-stat-label">{s.label}</span>
          </div>
        ))}
      </section>

      {/* 文案 + 搜索 + 按钮 */}
      <section className="hm-intro">
        <motion.div variants={fadeUp} initial="hidden" animate="show" custom={0}>
          <p className="hm-lead">
            文物、非遗、人物、民俗、小吃——每一条都带出处。跟着地图与文化智能体，把嘉州玩得明白又地道。
          </p>
          <div className="hm-actions">
            <Link to="/map" className="hm-btn hm-btn-primary">开始逛地图 <ChevronRight size={15} /></Link>
            <Link to="/plan" className="hm-btn hm-btn-ghost"><Sparkles size={15} /> 一句话生成方案</Link>
          </div>
          <div className="hm-search">
            <Search size={17} className="hm-search-icon" />
            <input value={kw} onChange={(e) => setKw(e.target.value)}
              placeholder="检索乐山的历史、非遗、古迹……"
              onKeyDown={(e) => e.key === 'Enter' && find()} />
            <button onClick={() => find()}>检索</button>
          </div>
          <div className="hm-examples">
            {exampleQuestions.map(q => (
              <button key={q} className="hm-chip" onClick={() => ask(q)}>{q}</button>
            ))}
          </div>
        </motion.div>
      </section>

      {/* 12 宫格圆形图标入口 */}
      <section className="hm-section">
        <div className="hm-sec-head"><b>全部功能</b><span>一图纵览 · 点选即达</span></div>
        <div className="hm-grid">
          {quickEntries.map(({ ic, title, to }) => (
            <Link key={title} to={to} className="hm-grid-item">
              <span className="hm-grid-ic">{ic}</span>
              <b>{title}</b>
            </Link>
          ))}
        </div>
      </section>

      {/* 杂志式大图推荐卡流 */}
      <section className="hm-section">
        <div className="hm-sec-head"><b>今日推荐</b><span>真实出处 · 本地带路</span></div>
        <div className="hm-mag">
          {recommend.map(it => (
            <Link key={it.title} to={it.to} className="hm-mag-card">
              <img src={it.src} alt={it.title} />
              <div className="hm-mag-txt"><b>{it.title}</b><span>{it.sub}</span></div>
            </Link>
          ))}
        </div>
      </section>

      {/* 共建入口：首页即可达，不单列导航 */}
      <section className="hm-cta">
        <span className="hm-kicker">社区共建 · 人人都是编辑部</span>
        <h2>你知道的嘉州，也该被看见</h2>
        <p>一条老街、一门手艺、一家值得推荐的小店——匿名提交即可，审核通过后真入库。</p>
        <Link to="/contribute" className="hm-btn hm-btn-primary">贡献一条线索 <ChevronRight size={15} /></Link>
      </section>
    </div>
  )
}
