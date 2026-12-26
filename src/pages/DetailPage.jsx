import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import GoBack from '../components/GoBack'
import AreaNavigation from '../components/AreaNavigation'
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
      <div className="detail pv dt-missing">
        <h2 className="pv-sec">未找到该条目</h2>
        <p className="pv-sub">这条档案可能已合并或下架，回地图按区县再找一次。</p>
        <GoBack to="/map" className="pv-btn p dt-back">
          <ArrowLeft size={15} /> 返回上一步
        </GoBack>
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
    <div className="detail pv">
      <GoBack to={`/county/${item.county}`} className="pv-back dt-back">
        <ArrowLeft size={15} /> 返回上一步
      </GoBack>

      <h2 className="pv-sec">{item.name}</h2>
      <p className="pv-sub">
        {county.name} · {item.level}　档案内容据地方志与官方公开资料整理，出处见右栏；坐标与级别以文物普查名录为准。
      </p>

      {/* 左图右档 */}
      <div className="dt-hero">
        <motion.div className="dt-hero-fig" initial="hidden" animate="show" variants={fadeUp}>
          <img src={item.images[0]} alt={item.name} className="dt-hero-img" />
          <span className="dt-level">{item.level}</span>
        </motion.div>

        <motion.aside className="dt-aside" initial="hidden" animate="show" variants={fadeUp}>
          <div className="pv-panel dt-card">
            <h3>档案信息</h3>
            <ul>
              <li><MapPin size={15} /> <span>所属区县</span><b>{county.name}</b></li>
              <li><Navigation size={15} /> <span>参考坐标</span><b>{item.lat.toFixed(4)}, {item.lng.toFixed(4)}</b></li>
              <li><Landmark size={15} /> <span>级别</span><b className="dt-card-level">{item.level.split('（')[0]}</b></li>
            </ul>
            <AreaNavigation key={item.id} item={item} county={county} />
            <a className="dt-source" href={item.source} target="_blank" rel="noreferrer">
              <ExternalLink size={15} /> 查看原始资料来源
            </a>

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
              className="pv-btn p dt-ai"
            >
              <Sparkles size={15} /> 和 AI 聊聊「{item.name}」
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
              className="pv-btn g dt-ai dt-ai-ghost"
            >
              <FileSearch size={15} /> 让史料勘误助手核对此条
            </Link>
          </div>
        </motion.aside>
      </div>

      {/* 正文 */}
      <motion.article className="pv-panel dt-main"
        initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp}
      >
        <h3><BookOpen size={17} /> 详细介绍</h3>
        <p className="dt-para">{item.desc}</p>

        {isHeritage && item.craft && (
          <>
            <h3 className="dt-h2-sp"><Landmark size={17} /> 技艺流程</h3>
            <p className="dt-para">{item.craft}</p>
          </>
        )}

        {isHeritage && item.inheritor && (
          <div className="dt-inheritor">
            <User size={15} /> 代表性传承人：{item.inheritor}
          </div>
        )}
      </motion.article>

      {/* 同区县相关 */}
      {related.length > 0 && (
        <section className="dt-related">
          <h3 className="dt-related-title">同区县相关条目 <ChevronRight size={15} /></h3>
          <div className="pv-cards dt-related-grid">
            {related.map(r => (
              <Link key={r.id} to={`/detail/${r.t}/${r.id}`} className="pv-card dt-related-card">
                <img className="pv-card-img" src={r.images[0]} alt={r.name} loading="lazy" />
                <div className="pv-card-body">
                  <span className="pv-card-label">{r.t === 'heritage' ? '非物质文化遗产' : '文物古迹'}</span>
                  <h4>{r.name}</h4>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
