import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  Map, Clock, Bot, Landmark, ScrollText, GraduationCap,
  ChevronRight, Search, ArrowDown, PenLine, BookMarked, Store, Sparkles,
} from 'lucide-react'
import counties from '../data/counties.json'
import { useCatalog } from '../api/catalog'
import CircularCarousel from '../components/CircularCarousel'
import './Home.css'

const exampleQuestions = [
  '犍为文庙和其他文庙有什么不一样？',
  '夹江竹纸为什么在古代叫贡纸？',
  '沐川草龙是怎么编出来的？',
  '用三句话把乐山讲给外国朋友',
]

// 入口按功能域分组：同类的收在一起，不再九宫格平铺占地方
const groups = [
  {
    title: '读懂嘉州',
    hint: '查得到、说得清',
    items: [
      { icon: Map, title: '文化地图', desc: '11 区县山水文脉，一图纵览', to: '/map' },
      { icon: BookMarked, title: '分类资源库', desc: '八类目 · 11 区县 · 逐条溯源', to: '/library' },
      { icon: Clock, title: '嘉州通史', desc: '从秦汉南安到今日嘉州', to: '/timeline' },
      { icon: Landmark, title: '区县档案', desc: '犍为 · 沐川 · 夹江重点深挖', to: '/county/qianwei' },
      { icon: ScrollText, title: '非遗宝库', desc: '4 项国家级非遗全收录', to: '/detail/heritage/jiajiang-zhuzhi' },
    ],
  },
  {
    title: '走进嘉州',
    hint: '走得动、玩得明白',
    items: [
      { icon: GraduationCap, title: '乡土研学', desc: '研学路线 · 任务卡 · 知识测验', to: '/study' },
      { icon: Bot, title: '文脉智能体', desc: '多角色 RAG · 只答乐山 · 答必带出处', to: '/ai' },
      { icon: Store, title: '嘉州好店', desc: '本地真实小吃 · 看招牌 · 联系店家', to: '/shops' },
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

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: (i = 0) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.6, delay: i * 0.08, ease: 'easeOut' },
  }),
}

export default function Home() {
  const navigate = useNavigate()
  const [kw, setKw] = useState('')
  // 文物 / 非遗计数：优先 API（含共建入库条目），失败回退本地 JSON
  const [relics] = useCatalog('relics')
  const [heritage] = useCatalog('heritage')
  const stats = [
    { num: counties.length, label: '覆盖区县' },
    { num: relics.length, label: '文物古迹' },
    { num: heritage.length, label: '非遗项目' },
    { num: heritage.filter(h => h.level.includes('国家级')).length, label: '国家级非遗' },
  ]
  const ask = (q) => navigate('/ai', { state: { question: q } })
  const find = (v) => {
    const s = (v ?? kw).trim()
    if (s) navigate('/search?q=' + encodeURIComponent(s))
  }

  return (
    <div className="home">
      <section className="hero">
        <div className="container hero-inner">
          <motion.p className="hero-kicker" variants={fadeUp} initial="hidden" animate="show" custom={0}>
            古嘉州 · 今乐山
          </motion.p>
          <motion.h1 className="hero-title" variants={fadeUp} initial="hidden" animate="show" custom={1}>
            嘉州文脉
          </motion.h1>
          <motion.div className="title-ornament hero-ornament" variants={fadeUp} initial="hidden" animate="show" custom={2}>
            <span>乐山本地人带路的文化旅行指南</span>
          </motion.div>
          <motion.p className="hero-sub" variants={fadeUp} initial="hidden" animate="show" custom={3}>
            本地人的真实推荐，讲清每一处古迹、非遗与小吃的来龙去脉——
            不踩坑、有出处，跟着地图和文化智能体，把乐山玩得明白又地道。
          </motion.p>
          <motion.p className="hero-audience" variants={fadeUp} initial="hidden" animate="show" custom={3}>
            <span>为谁而做</span> · 第一次来乐山、想避开游客陷阱的旅行者，以及做乡土研学的师生
          </motion.p>

          <motion.div className="hero-search" variants={fadeUp} initial="hidden" animate="show" custom={4}>
            <Search size={18} className="search-icon" />
            <input
              value={kw}
              onChange={(e) => setKw(e.target.value)}
              placeholder="检索乐山的历史、非遗、古迹……"
              onKeyDown={(e) => e.key === 'Enter' && find()}
            />
            <button onClick={() => find()}>检索 <ChevronRight size={16} /></button>
          </motion.div>

          <motion.p className="hero-search-hint" variants={fadeUp} initial="hidden" animate="show" custom={5}>
            回车检索文化条目 · 想直接提问，点下方示例交给文脉智能体
          </motion.p>

          <motion.div className="hero-plan-link" variants={fadeUp} initial="hidden" animate="show" custom={5}>
            <Link to="/plan">
              <Sparkles size={14} /> 不想翻资料？一句话生成专属于你的乐山活化方案 <ChevronRight size={14} />
            </Link>
          </motion.div>

          <motion.div className="hero-examples" variants={fadeUp} initial="hidden" animate="show" custom={5}>
            {exampleQuestions.map(q => (
              <button key={q} className="example-chip" onClick={() => ask(q)}>{q}</button>
            ))}
          </motion.div>

          <motion.div className="hero-carousel"
            initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.8, ease: 'easeOut' }}
          >
            <p className="hero-carousel-label">嘉州文化巡礼 · 拖动旋转 · 点击聚焦</p>
            <div className="carousel-wrap">
              <CircularCarousel
                items={carouselItems}
                preset="cylinder"
                intro="rise"
                cardWidth={190}
                aspectRatio={1}
                gap={18}
                speed={9}
                captions
                autoplay="drift"
                fadeColor="#222d31"
              />
            </div>
          </motion.div>

          <motion.div className="hero-stats" variants={fadeUp} initial="hidden" animate="show" custom={6}>
            {stats.map(s => (
              <div key={s.label} className="stat">
                <span className="stat-num">{s.num}</span>
                <span className="stat-label">{s.label}</span>
              </div>
            ))}
          </motion.div>

          <motion.div className="scroll-hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }}>
            <ArrowDown size={18} />
            <span>向下滑动</span>
          </motion.div>
        </div>
      </section>

      <div className="container home-entries">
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

        {/* 文脉共建：从九宫格里拎出来做成首页入口卡片，但仍保留直达路由 */}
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
