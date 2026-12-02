import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  Map, Bot, ChevronRight, Search, PenLine, Sparkles,
} from 'lucide-react'
import counties from '../data/counties.json'
import routes from '../data/routes.json'
import { useCatalog } from '../api/catalog'
import CircularCarousel from '../components/CircularCarousel'
import './Home.css'

const exampleQuestions = [
  '犍为文庙和其他文庙有什么不一样？',
  '夹江竹纸为什么在古代叫贡纸？',
  '沐川草龙是怎么编出来的？',
  '用三句话把乐山讲给外国朋友',
]

// 首屏宫格入口（预览版手机端 12 宫格）：用文字符号呼应预览版的圆形图标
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

// 功能分组卡片：同类收在一起，不占地方
const groups = [
  {
    title: '读懂嘉州',
    hint: '查得到 · 说得清',
    items: [
      { icon: Map, title: '文化地图', desc: '11 区县山水文脉，一图纵览', to: '/map' },
      { icon: PenLine, title: '分类资源库', desc: '八类目 · 11 区县 · 逐条溯源', to: '/library' },
      { icon: Bot, title: '文脉智能体', desc: '多角色 RAG · 只答乐山 · 答必带出处', to: '/ai' },
    ],
  },
  {
    title: '带走嘉州',
    hint: '走得动 · 玩得明白',
    items: [
      { icon: Sparkles, title: '活化方案', desc: '一句话生成专属于你的乐山行程', to: '/plan' },
      { icon: Map, title: '乡土研学', desc: '研学路线 · 任务卡 · 知识测验', to: '/study' },
      { icon: Bot, title: '嘉州好店', desc: '本地真实小吃 · 看招牌 · 联系店家', to: '/shops' },
    ],
  },
]

const carouselItems = [
  { src: '/images/buddha_raw.jpg', alt: '乐山大佛', title: '乐山大佛', subtitle: '世界双遗产' },
  { src: '/images/train.jpg', alt: '嘉阳小火车', title: '嘉阳小火车', subtitle: '工业活化石' },
  { src: '/images/yizu_raw.jpg', alt: '小凉山彝族火把节', title: '小凉山彝族', subtitle: '火把照夜' },
  { src: '/images/zhuzhi.jpg', alt: '夹江竹纸抄纸', title: '夹江竹纸', subtitle: '国家级非遗' },
  { src: '/images/nianhua.jpg', alt: '夹江年画门神', title: '夹江年画', subtitle: '国家级非遗' },
  { src: '/images/caolong.jpg', alt: '沐川草龙', title: '沐川草龙', subtitle: '国家级非遗' },
  { src: '/images/emeishan.jpg', alt: '峨眉山金顶', title: '峨眉山', subtitle: '世界双遗产' },
  { src: '/images/wenmiao.jpg', alt: '犍为文庙', title: '犍为文庙', subtitle: '全国文保' },
  { src: '/images/luocheng.jpg', alt: '罗城古镇船形街', title: '罗城古镇', subtitle: '云中一把梭' },
  { src: '/images/jinkou.jpg', alt: '金口大峡谷', title: '金口大峡谷', subtitle: '国家地质公园' },
]

// 海棠花瓣：固定位置数组，保证每次渲染一致（不引入随机数导致抖动）
const petals = [
  { left: '6%', size: 11, dur: 13, delay: 0 }, { left: '18%', size: 8, dur: 17, delay: 3 },
  { left: '29%', size: 13, dur: 15, delay: 7 }, { left: '41%', size: 9, dur: 19, delay: 1 },
  { left: '52%', size: 12, dur: 14, delay: 5 }, { left: '63%', size: 8, dur: 18, delay: 9 },
  { left: '74%', size: 11, dur: 16, delay: 2 }, { left: '85%', size: 10, dur: 20, delay: 6 },
  { left: '93%', size: 9, dur: 15, delay: 11 }, { left: '12%', size: 10, dur: 21, delay: 8 },
]

const fadeUp = {
  hidden: { opacity: 0, y: 22 },
  show: (i = 0) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.6, delay: i * 0.07, ease: 'easeOut' },
  }),
}

export default function Home() {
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
    <div className="home">
      <section className="pv-hero">
        <div className="pv-petals" aria-hidden="true">
          {petals.map((p, i) => (
            <span
              key={i}
              className="pv-petal"
              style={{
                left: p.left,
                width: p.size,
                height: p.size,
                animationDuration: p.dur + 's',
                animationDelay: p.delay + 's',
              }}
            />
          ))}
        </div>

        <div className="container pv-hero-inner">
          {/* 左：文案 + 搜索 + 按钮 */}
          <motion.div className="pv-hero-copy" variants={fadeUp} initial="hidden" animate="show" custom={0}>
            <motion.span className="pv-kicker" variants={fadeUp} custom={0}>古嘉州 · 今乐山</motion.span>
            <motion.h1 className="pv-title" variants={fadeUp} custom={1}>
              嘉州<em>文脉</em>
            </motion.h1>
            <motion.p className="pv-lead" variants={fadeUp} custom={2}>
              一图读尽乐山 11 区县的真实文脉。文物、非遗、人物、民俗、小吃——
              每一条都带出处，跟着地图与文化智能体，把嘉州玩得明白又地道。
            </motion.p>
            <motion.p className="pv-audience" variants={fadeUp} custom={3}>
              <b>为谁而做</b> · 第一次来乐山、想避开游客陷阱的旅行者，以及做乡土研学的师生
            </motion.p>
            <motion.div className="pv-actions" variants={fadeUp} custom={4}>
              <Link to="/map" className="pv-btn pv-btn-primary">
                <Map size={17} /> 开始逛地图 <ChevronRight size={16} />
              </Link>
              <Link to="/plan" className="pv-btn pv-btn-ghost">
                <Sparkles size={17} /> 一句话生成活化方案
              </Link>
            </motion.div>
            <motion.div className="pv-search" variants={fadeUp} custom={5}>
              <Search size={18} className="pv-search-icon" />
              <input
                value={kw}
                onChange={(e) => setKw(e.target.value)}
                placeholder="检索乐山的历史、非遗、古迹……"
                onKeyDown={(e) => e.key === 'Enter' && find()}
              />
              <button onClick={() => find()}>检索 <ChevronRight size={16} /></button>
            </motion.div>
            <motion.p className="pv-search-hint" variants={fadeUp} custom={6}>
              回车检索文化条目 · 或直接点下方示例交给文脉智能体
            </motion.p>
            <motion.div className="pv-examples" variants={fadeUp} custom={7}>
              {exampleQuestions.map(q => (
                <button key={q} className="pv-example" onClick={() => ask(q)}>{q}</button>
              ))}
            </motion.div>
          </motion.div>

          {/* 右：大佛配图卡 */}
          <motion.div
            className="pv-hero-art"
            initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.8, ease: 'easeOut' }}
          >
            <img src="/images/buddha_raw.jpg" alt="乐山大佛" />
            <span className="pv-art-stamp">世界双遗产</span>
            <div className="pv-art-cap">
              <b>乐山大佛</b>
              开凿于唐代 · 通高 71 米 · 世界文化与自然双重遗产
            </div>
          </motion.div>

          {/* 玻璃数字条 */}
          <motion.div className="pv-stats" variants={fadeUp} initial="hidden" animate="show" custom={6}>
            {stats.map(s => (
              <div key={s.label} className="pv-stat">
                <span className="pv-stat-num">{s.num}</span>
                <span className="pv-stat-label">{s.label}</span>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* 功能宫格 + 环形轮播 + 分组入口 */}
      <div className="container">
        <section className="pv-quick">
          <div className="pv-section-head">
            <h2>全部功能</h2>
            <span>一图纵览 · 点选即达</span>
          </div>
          <div className="pv-grid">
            {quickEntries.map(({ ic, title, to }) => (
              <Link key={title} to={to} className="pv-grid-item">
                <span className="pv-grid-ic">{ic}</span>
                <b>{title}</b>
              </Link>
            ))}
          </div>
        </section>

        <section className="pv-carousel">
          <div className="pv-carousel-head">
            <h2>嘉州文化巡礼</h2>
            <span>拖动旋转 · 点击聚焦 · 10 处真实文脉</span>
          </div>
          <div className="pv-carousel-stage">
            <CircularCarousel
              items={carouselItems}
              preset="cylinder"
              intro="rise"
              cardWidth={180}
              aspectRatio={1}
              gap={18}
              speed={9}
              captions
              autoplay="drift"
              fadeColor="#2b241f"
            />
          </div>
        </section>

        {/* 今日推荐：杂志式大图卡 */}
        <section className="pv-recommend">
          <div className="pv-section-head">
            <h2>今日推荐</h2>
            <span>真实出处 · 本地带路</span>
          </div>
          <div className="pv-mag">
            {[
              { src: '/images/buddha_raw.jpg', title: '乐山大佛', sub: '世界双遗产', to: '/detail/scenic/leshan-buddha' },
              { src: '/images/zhuzhi.jpg', title: '夹江竹纸', sub: '国家级非遗', to: '/detail/heritage/jiajiang-zhuzhi' },
              { src: '/images/train.jpg', title: '嘉阳小火车', sub: '工业活化石', to: '/detail/scenic/jiayang-train' },
              { src: '/images/caolong.jpg', title: '沐川草龙', sub: '国家级非遗', to: '/detail/heritage/muchuan-caolong' },
            ].map(it => (
              <Link key={it.title} to={it.to} className="pv-mag-card">
                <img src={it.src} alt={it.title} />
                <div className="pv-mag-txt"><b>{it.title}</b><span>{it.sub}</span></div>
              </Link>
            ))}
          </div>
        </section>

        {groups.map((group, gi) => (
          <section className="entry-section" key={group.title}>
            <div className="entry-section-head">
              <h2>{group.title}</h2>
              <span>{group.hint}</span>
            </div>
            <div className="entry-grid">
              {group.items.map(({ icon: Icon, title, desc, to }, i) => (
                <motion.div key={title} variants={fadeUp} initial="hidden" animate="show" custom={i + gi * 2}>
                  <Link to={to} className="card entry-card">
                    <Icon size={24} className="entry-icon" />
                    <h3 className="entry-title">{title}</h3>
                    <p className="entry-desc">{desc}</p>
                    <span className="entry-go">查看 <ChevronRight size={14} /></span>
                  </Link>
                </motion.div>
              ))}
            </div>
          </section>
        ))}

        {/* 文脉共建：首页入口卡片，路由保留 */}
        <section className="contribute-cta">
          <div className="contribute-cta-icon"><PenLine size={26} /></div>
          <div className="contribute-cta-text">
            <span className="ds-kicker">社区共建 · 人人都是编辑部</span>
            <h2>你知道的嘉州，也该被看见</h2>
            <p>一条老街、一门手艺、一家值得推荐的小店——匿名提交即可，审核通过后真入库，出处全程可查。</p>
          </div>
          <Link to="/contribute" className="ds-btn contribute-cta-btn">
            贡献一条线索 <ChevronRight size={16} />
          </Link>
        </section>
      </div>
    </div>
  )
}
