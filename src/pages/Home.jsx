import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  Map, Clock, Bot, Landmark, ScrollText, GraduationCap, Users, Feather,
  ChevronRight, Search, ArrowDown, PenLine, BookMarked,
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

const entries = [
  { icon: Map, no: '01', title: '乐山文化地图', desc: '11 区县山水文脉，一图纵览', to: '/map' },
  { icon: Clock, no: '02', title: '嘉州通史', desc: '从秦汉南安到今日嘉州', to: '/timeline' },
  { icon: Bot, no: '03', title: '文脉智能体', desc: '史官 / 传承人 / 向导 / 勘误', to: '/ai' },
  { icon: Landmark, no: '04', title: '区县档案', desc: '犍为 · 沐川 · 夹江重点深挖', to: '/county/qianwei' },
  { icon: ScrollText, no: '05', title: '非遗宝库', desc: '4 项国家级非遗全收录', to: '/detail/heritage/jiajiang-zhuzhi' },
  { icon: BookMarked, no: '06', title: '分类资源库', desc: '八类目 · 11 区县 · 逐条溯源', to: '/library' },
  { icon: GraduationCap, no: '07', title: '乡土研学', desc: '研学路线 · 任务卡 · 知识测验', to: '/study' },
  { icon: Users, no: '08', title: '乡土名人谱', desc: '乐山人物，按朝代排列', to: '/figures' },
  { icon: Feather, no: '09', title: '风味嘉州', desc: '景点美食 · 三江滋味', to: '/travel' },
  { icon: PenLine, no: '10', title: '文脉共建', desc: '提交线索 · 人人都是地方志编者', to: '/contribute' },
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
  // 搜索框 = 全域检索；下方示例问题 = 交给文脉智能体作答
  const ask = (q) => navigate('/ai', { state: { question: q } })
  const find = (v) => {
    const s = (v ?? kw).trim()
    if (s) navigate('/search?q=' + encodeURIComponent(s))
  }

  return (
    <div className="home">
      {/* Hero */}
      <section className="hero">
        <div className="container hero-inner">
          <motion.p className="hero-kicker" variants={fadeUp} initial="hidden" animate="show" custom={0}>
            古嘉州 · 今乐山
          </motion.p>
          <motion.h1 className="hero-title" variants={fadeUp} initial="hidden" animate="show" custom={1}>
            嘉州文脉
          </motion.h1>
          <motion.div className="title-ornament hero-ornament" variants={fadeUp} initial="hidden" animate="show" custom={2}>
            <span>乐山乡土文化智能数字地图</span>
          </motion.div>
          <motion.p className="hero-sub" variants={fadeUp} initial="hidden" animate="show" custom={3}>
            整合地方志、文物古迹、非遗民俗与历史人物，
            以交互式地图与文化智能体，让千年嘉州可看、可问、可研学。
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

          <motion.p className="hero-search-hint"
            variants={fadeUp} initial="hidden" animate="show" custom={5}
          >
            回车检索文化条目 · 想直接提问，点下方示例交给文脉智能体
          </motion.p>

          <motion.div className="hero-examples" variants={fadeUp} initial="hidden" animate="show" custom={5}>
            {exampleQuestions.map(q => (
              <button key={q} className="example-chip" onClick={() => ask(q)}>{q}</button>
            ))}
          </motion.div>

          {/* 环形旋转木马：紧跟搜索框 */}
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

          <motion.div className="scroll-hint"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            transition={{ delay: 1.2 }}
          >
            <ArrowDown size={18} />
            <span>向下滑动</span>
          </motion.div>
        </div>
      </section>

      {/* 风物志入口（沉浸式叙事） */}
      <section className="fengwu-cta">
        <div className="container">
          <motion.div className="fengwu-cta-inner"
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
          >
            <Feather className="fengwu-cta-icon" size={26} />
            <p className="fengwu-cta-kicker">山水有形 · 风物留名</p>
            <h2 className="fengwu-cta-title">嘉州风物志</h2>
            <p className="fengwu-cta-desc">
              佛是一座山，火车穿云过，彝家灯火明。
              三章风物，以长卷展开，带你走进乐山最具代表性的山水人文。
            </p>
            <Link to="/fengwu" className="fengwu-cta-btn">
              展开长卷 <ChevronRight size={16} />
            </Link>
          </motion.div>
        </div>
      </section>

      {/* 功能入口 */}
      <section className="container entries">
        <div className="section-head">
          <h2>开始探索</h2>
          <p className="section-dim">十个入口，走进嘉州</p>
        </div>
        <div className="entry-grid">
          {entries.map(({ icon: Icon, no, title, desc, to }, i) => (
            <motion.div key={title}
              variants={fadeUp} initial="hidden" whileInView="show"
              viewport={{ once: true, amount: 0.3 }} custom={i}
            >
              <Link to={to} className="card entry-card">
                <span className="entry-no">{no}</span>
                <Icon size={26} className="entry-icon" />
                <h3 className="entry-title">{title}</h3>
                <p className="entry-desc">{desc}</p>
                <span className="entry-go">查看 <ChevronRight size={14} /></span>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  )
}
