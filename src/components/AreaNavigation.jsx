import { useEffect, useRef, useState } from 'react'
import { CarFront, Check, Footprints, MapPin, Navigation, QrCode, Search, X } from 'lucide-react'
import { api } from '../api/client'
import { navigationUrl, searchUrl } from '../utils/studyNavigation'
import { JourneyDialog } from './StudyNavigation'
import './AreaNavigation.css'

const keywords = {
  'leshan-buddha': '乐山大佛文化广场游客中心', 'jiayang-train': '嘉阳小火车跃进站',
  'emei-mountain': '峨眉山报国寺客运中心', emeishan: '峨眉山报国寺客运中心',
  'niuhua-malatang': '牛华麻辣烫', 'song-brush': '宋笔', 'heizhugou': '黑竹沟景区游客中心',
  'mabian-dafengding': '四川马边大风顶国家级自然保护区服务中心',
  'qiaojiao-beef': '跷脚牛肉', 'tianpi-duck': '甜皮鸭', 'xiba-tofu': '西坝豆腐',
}

function AreaPicker({ county, item, close }) {
  const dialog = useRef(null)
  const topic = keywords[item.id] || item.name.split(/[（(·]/)[0].replace(/制作技艺$|生产加工技艺$/, '').slice(0, 36)
  const [input, setInput] = useState(topic)
  const [query, setQuery] = useState({ keyword: topic })
  const [data, setData] = useState(null)
  const [selected, setSelected] = useState(null)
  const [mode, setMode] = useState('driving')
  const [qr, setQr] = useState(false)
  const current = data?.query === query ? data : null
  const suggestions = [...new Set([topic, ...(['niuhua-malatang', 'niuhua'].includes(item.id) ? ['牛华镇'] : []), county.name + '文化馆', county.name + '客运站'])]
  function search(keyword) {
    setInput(keyword)
    setSelected(null)
    setQuery({ keyword: keyword.trim() })
  }
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const result = await api.post('/api/study/area-places', { county: county.id, keyword: query.keyword }, false, controller.signal)
        if (!controller.signal.aborted) setData({ ...result, query })
      } catch (e) {
        if (!controller.signal.aborted) setData({ query, error: e.message.includes('后端') ? '地点服务暂时离线' : e.message })
      }
    }, 100)
    return () => { clearTimeout(timer); controller.abort() }
  }, [county.id, query])
  return (
    <dialog className="area-dialog" ref={dialog} onCancel={(e) => { if (e.target === dialog.current) close() }} aria-label="选择高德导航目的地"
      onClick={(e) => { if (e.target === dialog.current) close() }}>
      <div className="area-content">
        <div className="area-heading">
          <div><small>高德地图 · {county.name}</small><h3>选择到访地点</h3></div>
          <button type="button" onClick={close} aria-label="关闭选点"><X size={18} /></button>
        </div>
        <p>「{item.name}」的相关地点仅供选择。请核对名称和地址后再出发。</p>
        <form onSubmit={(e) => { e.preventDefault(); search(input) }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={36} placeholder="搜索区县内的场馆、门店或入口" aria-label="搜索到访地点" />
          <button type="submit" disabled={input.trim().length < 2}><Search size={15} />搜索</button>
        </form>
        <div className="area-choices">{suggestions.map((name) => <button type="button" key={name}
          aria-pressed={query.keyword === name} onClick={() => search(name)}>{name}</button>)}</div>
        <div className="area-results" aria-live="polite">
          {!current ? <p>正在查找{county.name}的地点…</p> : current.options?.length ? current.options.map((p) => (
            <button type="button" key={p.id} aria-pressed={selected?.id === p.id} onClick={() => setSelected(p)}>
              <MapPin size={17} /><span><strong>{p.name}</strong><small>{p.entrance && '入口 · '}{p.address || county.name}</small></span>
              {selected?.id === p.id && <Check size={17} />}
            </button>
          )) : <p>{current.error || (current.unavailable ? '高德标注该场所暂不开放，请更换地点。' : '区县内没有匹配地点，请尝试其他名称。')}
            {!current.unavailable && <a href={searchUrl(county.name, query.keyword)} target="_blank" rel="noreferrer">去高德地图搜索</a>}</p>}
        </div>
        <div className="area-bottom">
          <div className="area-modes">
            <button type="button" aria-pressed={mode === 'driving'} onClick={() => setMode('driving')}><CarFront size={15} />驾车</button>
            <button type="button" aria-pressed={mode === 'walking'} onClick={() => setMode('walking')}><Footprints size={15} />步行</button>
          </div>
          {selected ? <>
            <div className="area-target">前往 {selected.name}</div>
            <div className="area-actions">
              <a href={navigationUrl(selected, mode)} target="_blank" rel="noreferrer"><Navigation size={16} />从当前位置导航</a>
              <button type="button" onClick={() => setQr(true)}><QrCode size={16} />手机扫码</button>
            </div>
          </> : <p>选中地点后，可打开高德或用手机扫码导航。</p>}
        </div>
      </div>
      {qr && selected && <JourneyDialog destination={selected} mode={mode} close={() => setQr(false)} />}
    </dialog>
  )
}

export default function AreaNavigation({ item, county }) {
  const [open, setOpen] = useState(false)
  if (!county) return null
  return <>
    <button type="button" className="pv-btn g area-open" onClick={() => setOpen(true)}>
      <Navigation size={15} />高德导航 · 选择到访地点
    </button>
    {open && <AreaPicker key={item.id} item={item} county={county} close={() => setOpen(false)} />}
  </>
}
