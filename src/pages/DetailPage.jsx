import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import GoBack from '../components/GoBack'
import {
  ArrowLeft, MapPin, Navigation, BookOpen, User, ExternalLink,
  Sparkles, Landmark, ChevronRight, FileSearch,
} from 'lucide-react'
import counties from '../data/counties.json'
import { useCatalog } from '../api/catalog'
import './DetailPage.css'

const fadeUp = {
  hidden: { opacity: 0, y: 26 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
}

export default function DetailPage() {
  const { type, id } = useParams()
  const isHeritage = type === 'heritage'
  const [relics, loadingRelics] = useCatalog('relics')
  const [heritage, loadingHeritage] = useCatalog('heritage')
  const pool = isHeritage ? heritage : relics
  const item = pool.find(x => x.id === id)
  const loading = isHeritage ? loadingHeritage : loadingRelics

  // 后端数据未到位前，先不要误报"未找到"（共建入库的 cm-* 条目首屏走本地兜底）
  if (!item && !loading) {
    return (
      <div className="container dt-missing">
        <h1>未找到该条目</h1>
        <GoBack to="/map" className="dt-back-home" />
      </div>
    )
  }
  if (!item) return null

  const county = counties.find(c => c.id === item.county)
  const related = [
    ...relics.filter(x => x.county === item.county && x.id !== item.id).map(x => ({ ...x, t: 'relics' })),
    ...heritage.filter(x => x.county === item.county && x.id !== item.id).map(x => ({ ...x, t: 'heritage' })),
  ].slice(0, 4)

  return (
    <div className="detail">
      {/* 顶部大图 */}
      <header className="dt-hero">
        <img src={item.images[0]} alt={item.name} className="dt-hero-img" />
        <div className="dt-hero-mask" />
        <div className="container dt-hero-inner">
          <motion.div initial="hidden" animate="show" variants={fadeUp}>
            <GoBack to={`/county/${item.county}`} className="dt-crumb">
              <ArrowLeft size={15} /> 返回上一步
            </GoBack>
            <span className="dt-level">{item.level}</span>
            <h1 className="dt-name">{item.name}</h1>
            <p className="dt-loc">
              <MapPin size={15} /> {county.name}
            </p>
          </motion.div>
        </div>
      </header>

      {/* 主体 */}
      <div className="container dt-body">
        <motion.article className="dt-main"
          initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp}
        >
          <h2 className="dt-h2"><BookOpen size={20} /> 详细介绍</h2>
          <p className="dt-para">{item.desc}</p>

          {isHeritage && item.craft && (
            <>
              <h2 className="dt-h2"><Landmark size={20} /> 技艺流程</h2>
              <p className="dt-para">{item.craft}</p>
            </>
          )}

          {isHeritage && item.inheritor && (
            <div className="dt-inheritor">
              <User size={17} /> 代表性传承人：{item.inheritor}
            </div>
          )}

          {/* AI 入口：带上当前条目作为对话上下文 */}
          <Link
            to="/ai"
            state={{
              question: `请介绍一下「${item.name}」`,
              context: {
                type: isHeritage ? 'heritage' : 'relics',
                id: item.id,
                name: item.name,
                typeName: isHeritage ? '非物质文化遗产' : '文物古迹',
              },
            }}
            className="dt-ai"
          >
            <Sparkles size={17} /> 和 AI 聊聊「{item.name}」
            <ChevronRight size={16} className="dt-ai-arrow" />
          </Link>

          <Link
            to="/ai"
            state={{
              agent: 'reviewer',
              question: `请核对下面这段关于「${item.name}」的介绍，判断哪些与地方志记载一致、哪些有冲突或查无记载：\n${item.desc}`,
              context: {
                type: isHeritage ? 'heritage' : 'relics',
                id: item.id,
                name: item.name,
                typeName: isHeritage ? '非物质文化遗产' : '文物古迹',
              },
            }}
            className="dt-ai dt-ai-ghost"
          >
            <FileSearch size={17} /> 让史料勘误助手核对此条
            <ChevronRight size={16} className="dt-ai-arrow" />
          </Link>
        </motion.article>

        {/* 信息栏 */}
        <motion.aside className="dt-aside"
          initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp}
        >
          <div className="dt-card">
            <h3>档案信息</h3>
            <ul>
              <li><MapPin size={15} /> <span>所属区县</span><b>{county.name}</b></li>
              <li><Navigation size={15} /> <span>坐标</span><b>{item.lat.toFixed(4)}, {item.lng.toFixed(4)}</b></li>
              <li><Landmark size={15} /> <span>级别</span><b className="dt-card-level">{item.level.split('（')[0]}</b></li>
            </ul>
            <a className="dt-source" href={item.source} target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> 查看原始资料来源
            </a>
          </div>
        </motion.aside>
      </div>

      {/* 同区县相关 */}
      {related.length > 0 && (
        <section className="container dt-related">
          <h2 className="dt-h2">同区县相关条目</h2>
          <div className="dt-related-grid">
            {related.map(r => (
              <Link key={r.id} to={`/detail/${r.t}/${r.id}`} className="dt-related-card">
                <div className="dt-related-img"><img src={r.images[0]} alt={r.name} loading="lazy" /></div>
                <span className="dt-related-name">{r.name}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
