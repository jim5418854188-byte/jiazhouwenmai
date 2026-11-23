import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import GoBack from '../components/GoBack'
import {
  ArrowLeft, BookOpen, MapPin, Clock3, ExternalLink,
  ChevronRight, Sparkles, FileSearch, ScrollText,
} from 'lucide-react'
import counties from '../data/counties.json'
import { useCatalog } from '../api/catalog'
import {
  findHistory, historyNeighbours, historySameCounty,
} from '../utils/historyDetail'
import './HistoryDetailPage.css'

const fadeUp = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: 'easeOut' } },
}

export default function HistoryDetailPage() {
  const { id } = useParams()
  const [timeline] = useCatalog('timeline')
  const found = findHistory(id, timeline)

  if (!found) {
    return (
      <div className="container his-missing">
        <h1>未找到这条历史记载</h1>
        <p>这条大事可能已调整，返回资源库重新挑选吧。</p>
        <div className="his-missing-ops">
          <GoBack to="/library?type=timeline" className="his-back-home" />
          <Link to="/timeline" className="his-back-ghost">查看嘉州通史</Link>
        </div>
      </div>
    )
  }

  const { item, key, detail } = found
  const county = counties.find((c) => c.id === item.county)
  const neighbours = historyNeighbours(item, timeline, 2)
  const sameCounty = historySameCounty(item, timeline, 5)
  const paragraphs = detail ? detail.match(/[^。]+。?/g)?.filter(Boolean) || [detail] : []
  const shortTitle = String(item.event || '').length > 34
    ? `${String(item.event).slice(0, 34)}……`
    : item.event

  return (
    <div className="his-page">
      <div className="container">
        <motion.header className="his-hero" initial="hidden" animate="show" variants={fadeUp}>
          <div className="his-hero-top">
            <GoBack to="/library?type=timeline" className="his-crumb">
              <ArrowLeft size={15} /> 返回上一步
            </GoBack>
            <span className="his-kind"><ScrollText size={14} /> 乐山历史大事</span>
          </div>
          <div className="his-year"><Clock3 size={16} /> {item.year}</div>
          <h1 className="his-title">{item.event}</h1>
          <div className="his-meta">
            {county && (
              <Link to={`/county/${county.id}`} className="his-county">
                <MapPin size={14} /> {county.name}
              </Link>
            )}
            <span>共 {timeline.length} 条大事中的一条</span>
          </div>
        </motion.header>

        <div className="his-body">
          <motion.article className="his-main"
            initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp}
          >
            <section className="his-block">
              <h2 className="his-h2"><ScrollText size={19} /> 事件原文</h2>
              <div className="his-quote">
                <p>{item.event}</p>
                <span>本平台收录的地方志摘要 · 完整记载请见右下角出处</span>
              </div>
            </section>

            <section className="his-block">
              <h2 className="his-h2"><BookOpen size={19} /> 历史解读</h2>
              {paragraphs.length > 0 ? (
                <div className="his-prose">
                  {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
                </div>
              ) : (
                <p className="his-prose his-empty">该条暂无补充解读，可点击出处查看原始记载。</p>
              )}
              <p className="his-disclaimer">
                解读依据本条出处及本站已溯源的同区县资料整理，不是史料原文照录；如有出入，请以原始来源为准。
              </p>
            </section>

            {neighbours.length > 0 && (
              <section className="his-block">
                <h2 className="his-h2"><Clock3 size={19} /> 前后脉络</h2>
                <div className="his-timeline">
                  {neighbours.map(({ item: n, key: nk, before }) => (
                    <Link key={nk} to={`/history/${nk}`} className="his-neighbour">
                      <span className={'his-dot' + (before ? ' before' : '')} />
                      <span className="his-neighbour-year">{n.year}</span>
                      <span className="his-neighbour-text">{n.event}</span>
                      <ChevronRight size={14} />
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <Link
              to="/ai"
              state={{
                question: `请详细讲讲乐山历史上的这件事：${item.event}`,
                context: { type: 'timeline', id: key, name: shortTitle, typeName: '历史大事' },
              }}
              className="his-ai"
            >
              <Sparkles size={17} /> 和文脉智能体聊聊这段历史 <ChevronRight size={16} />
            </Link>
            <Link
              to="/ai"
              state={{
                agent: 'reviewer',
                question: `请核对下面这段乐山历史大事的介绍，判断哪些与地方志记载一致、哪些有冲突或查无记载：\n${item.event}\n${detail}`,
                context: { type: 'timeline', id: key, name: shortTitle, typeName: '历史大事' },
              }}
              className="his-ai his-ai-ghost"
            >
              <FileSearch size={17} /> 让史料勘误助手核对这一条 <ChevronRight size={16} />
            </Link>
          </motion.article>

          <motion.aside className="his-aside"
            initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp}
          >
            <div className="his-card">
              <h3>档案信息</h3>
              <ul>
                <li><Clock3 size={15} /><span>年代</span><b>{item.year}</b></li>
                <li><MapPin size={15} /><span>所属区县</span><b>{county ? county.name : '乐山市'}</b></li>
                <li><ScrollText size={15} /><span>类别</span><b>历史大事</b></li>
              </ul>
              {item.source && String(item.source).startsWith('http') && (
                <a className="his-source" href={item.source} target="_blank" rel="noreferrer">
                  <ExternalLink size={15} /> 查看原始资料来源
                </a>
              )}
              <p className="his-note">本条无配图，不补用示意图片；所有文字均可点击出处溯源。</p>
            </div>

            {sameCounty.length > 0 && (
              <div className="his-card his-card-list">
                <h3>{county ? county.name : '乐山'} · 其他记载</h3>
                <div className="his-same">
                  {sameCounty.map(({ item: s, key: sk }) => (
                    <Link key={sk} to={`/history/${sk}`} className="his-same-item">
                      <span>{s.year}</span>
                      <p>{s.event}</p>
                      <ChevronRight size={13} />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <Link to="/timeline" className="his-all">
              看完整嘉州通史 <ChevronRight size={14} />
            </Link>
          </motion.aside>
        </div>
      </div>
    </div>
  )
}
