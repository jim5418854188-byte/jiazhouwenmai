import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Gift, ExternalLink, Sparkles, Info, MapPin } from 'lucide-react'
import heritage from '../data/heritage.json'
import counties from '../data/counties.json'
import realPhotos from '../data/creative-realphotos.json'
import './CreativePage.css'

// 有权威出处的传承人实拍照片：覆盖对应非遗的水墨示意图（不编造，见 creative-realphotos.json 出处）
const photoByHeritage = Object.fromEntries(
  (Array.isArray(realPhotos) ? realPhotos : []).map((p) => [p.heritageId, p])
)

// 按非遗技艺关键词，给出可能的文创开发方向（构想，非在售商品）
const IDEAS = [
  { keys: ['草', '编', '竹', '扎'], list: ['迷你编织摆件', '草编书签/挂饰', '手工体验材料包', '节庆主题礼盒'] },
  { keys: ['年画', '画', '木版'], list: ['木版画复刻卡', '帆布包/冰箱贴', '春节限定红包', '手作拓印体验套装'] },
  { keys: ['茶', '花茶', '叶'], list: ['伴手礼茶包', '联名茶具', '茶香囊', '产地风物礼盒'] },
  { keys: ['豆腐乳', '泡菜', '牛肉', '甩菜', '泡子酒', '海氏'], list: ['地方风味礼盒', '非遗美食地图', '手作食谱卡', '探店打卡套装'] },
  { keys: ['武术', '武'], list: ['武术主题文创', '功夫体验营', 'IP 形象盲盒', '名山联名周边'] },
  { keys: ['灯', '麒麟', '龙'], list: ['节庆灯彩摆件', 'Q 版 IP 公仔', '夜游光影周边', '非遗主题拼装模型'] },
  { keys: ['号子', '歌', '山歌', '经诵'], list: ['声音明信片', '歌词手账本', '非遗音频地图', '主题歌单周边'] },
  { keys: ['绣', '刺', '服饰', '婚俗'], list: ['刺绣纹样丝巾', '民族风配饰', '纹样数字贴纸', '婚俗主题插画'] },
  { keys: ['祭', '礼仪', '孔'], list: ['文庙主题书签', '礼仪文化绘本', '大成殿建筑模型', '开学礼文创套装'] },
  { keys: ['乌木', '雕刻', '石'], list: ['乌木小件摆件', '雕刻纹样拓印', '文房小物', '非遗工艺 sample 盒'] },
]
const DEFAULT_IDEAS = ['非遗主题明信片', '技艺故事绘本', '联名文创小物', '体验活动周边']

function ideasFor(h) {
  const text = `${h.name} ${h.craft || ''} ${h.desc || ''}`
  const hit = IDEAS.find((g) => g.keys.some((k) => text.includes(k)))
  return hit ? hit.list : DEFAULT_IDEAS
}

const LEVEL_SHORT = (lv = '') => lv.includes('国家级') ? '国家级' : lv.includes('省级') ? '省级' : lv.includes('市级') ? '市级' : '非遗'

export default function CreativePage() {
  const [countyFilter, setCountyFilter] = useState('')
  const list = useMemo(() => {
    const arr = Array.isArray(heritage) ? heritage : []
    return countyFilter ? arr.filter((h) => h.county === countyFilter) : arr
  }, [countyFilter])
  const countiesWithHeritage = useMemo(() => {
    const ids = [...new Set((Array.isArray(heritage) ? heritage : []).map((h) => h.county))]
    return counties.filter((c) => ids.includes(c.id))
  }, [])

  return (
    <div className="cr-page">
      <header className="cr-head">
        <div className="container">
          <div className="cr-head-inner">
            <Gift size={30} className="cr-head-icon" />
            <div>
              <h1>嘉州造物 · 非遗文创</h1>
              <p>把乐山的手艺带回家。这里以本站收录的 {Array.isArray(heritage) ? heritage.length : 0} 项非遗为灵感，展示可开发的文创方向——让老手艺变成能看见、能使用、能讲得出故事的日常之物。</p>
            </div>
          </div>
        </div>
      </header>

      <div className="container cr-body">
        <div className="cr-notice">
          <Info size={16} />
          <span>本站为乡土文化数字地图，<b>不直接售卖商品</b>。下方"文创方向"是基于非遗技艺提出的开发构想，非在售商品；标注"传承人实拍"的卡片为带出处的真实照片，其余为示意图。如需购买或体验，请通过来源链接或联系传承人核实。</span>
        </div>

        <div className="cr-filter">
          <button className={'cr-chip' + (!countyFilter ? ' on' : '')} onClick={() => setCountyFilter('')}>全部 {Array.isArray(heritage) ? heritage.length : 0}</button>
          {countiesWithHeritage.map((c) => (
            <button key={c.id} className={'cr-chip' + (countyFilter === c.id ? ' on' : '')} onClick={() => setCountyFilter(c.id)}>{c.name}</button>
          ))}
        </div>

        <div className="cr-grid">
          {list.map((h, i) => {
            const photo = photoByHeritage[h.id]
            const img = photo ? photo.image : (Array.isArray(h.images) ? h.images[0] : h.image)
            return (
              <motion.article className="cr-card" key={h.id}
                initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .15 }}
                transition={{ duration: .4, delay: (i % 3) * .05 }}>
                <div className="cr-card-media">
                  {img ? <img src={img} alt={photo ? `${photo.person}（传承人实拍）` : h.name} /> : <div className="cr-noimg"><Gift size={26} /></div>}
                  <span className="cr-level">{LEVEL_SHORT(h.level)}</span>
                  {photo && <span className="cr-realphoto">传承人实拍</span>}
                </div>
                <div className="cr-card-body">
                  <div className="cr-card-county"><MapPin size={12} /> {counties.find((c) => c.id === h.county)?.name || h.county}</div>
                  <h3>{h.name}</h3>
                  {photo ? (
                    <p className="cr-inheritor cr-inheritor-photo">
                      实拍：{photo.person} · {photo.personTitle}
                    </p>
                  ) : (h.inheritor && <p className="cr-inheritor">传承人：{h.inheritor}</p>)}
                  <p className="cr-craft">{(h.craft || h.desc || '').slice(0, 88)}…</p>
                  <div className="cr-ideas">
                    <span className="cr-ideas-label"><Sparkles size={12} /> 可开发文创方向 <i>（构想）</i></span>
                    <div className="cr-idea-tags">
                      {ideasFor(h).map((idea) => <span key={idea}>{idea}</span>)}
                    </div>
                  </div>
                  <div className="cr-links">
                    <Link to={`/detail/heritage/${h.id}`}>看技艺详情 <ExternalLink size={12} /></Link>
                    {photo ? (
                      <a href={photo.source} target="_blank" rel="noreferrer">实拍出处 · {photo.sourceName} <ExternalLink size={12} /></a>
                    ) : (h.source && <a href={h.source} target="_blank" rel="noreferrer">资料出处 <ExternalLink size={12} /></a>)}
                  </div>
                </div>
              </motion.article>
            )
          })}
        </div>

        <div className="cr-cta">
          <div>
            <h3>有好手艺，想让它被更多人看见？</h3>
            <p>非遗传承人、手作商家可提交入驻，通过核对后收录进本站推荐。</p>
          </div>
          <Link to="/shop-join" className="cr-cta-btn"><Gift size={15} /> 申请入驻</Link>
        </div>
      </div>
    </div>
  )
}
