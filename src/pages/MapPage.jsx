import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { MapContainer, GeoJSON, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import {
  Search, ChevronRight, Landmark, Sparkles, RotateCcw, Layers, X,
  Mountain, Utensils, Users,
} from 'lucide-react'
import counties from '../data/counties.json'
import geojson from '../data/leshan-bound.json'
import { useCatalog } from '../api/catalog'
import 'leaflet/dist/leaflet.css'
import './MapPage.css'

// 区县英文 id → 行政区划代码
const adcodeMap = {
  shizhong: 511102, shawan: 511111, wutongqiao: 511112, jinkouhe: 511113,
  qianwei: 511123, jingyan: 511124, jiajiang: 511126, muchuan: 511129,
  ebian: 511132, mabian: 511133, emeishan: 511181,
}
const adcodeToId = Object.fromEntries(Object.entries(adcodeMap).map(([k, v]) => [v, k]))

// 点位自定义圆点
function makeDot(color, size = 20) {
  return L.divIcon({
    className: 'map-dot',
    html: `<span style="--dot:${color};width:${size - 6}px;height:${size - 6}px"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  })
}
const ICON = {
  relics: makeDot('#c9a961'),
  heritage: makeDot('#c04a3e'),
  scenic: makeDot('#6fa0a6'),
  foods: makeDot('#b07d4a', 16),
  figures: makeDot('#7a6b8f', 16),
}

// 五类点位图例
const TYPES = [
  { key: 'all', label: '全部', icon: Layers },
  { key: 'relics', label: '文物', icon: Landmark },
  { key: 'heritage', label: '非遗', icon: Sparkles },
  { key: 'scenic', label: '景点', icon: Mountain },
  { key: 'foods', label: '美食', icon: Utensils },
  { key: 'figures', label: '名人', icon: Users },
]

// 手机窄屏初始层级更小，保证 11 区县全域可见
const INITIAL_ZOOM = typeof window !== 'undefined' && window.innerWidth < 760 ? 8 : 9

// 选中区县 → 地图飞行定位
function MapController({ selectedCounty }) {
  const map = useMap()
  useEffect(() => {
    if (!selectedCounty) return
    const c = counties.find(x => x.id === selectedCounty)
    if (c) map.flyTo([c.lat, c.lng], 11, { duration: 1.1 })
  }, [selectedCounty, map])
  return null
}

// 移动端地址栏收放、旋屏后，leaflet 不会自动重算容器尺寸，需手动 invalidateSize
function MapResizer() {
  const map = useMap()
  useEffect(() => {
    const fix = () => map.invalidateSize()
    const t = setTimeout(fix, 300)
    window.addEventListener('resize', fix)
    window.addEventListener('orientationchange', fix)
    return () => {
      clearTimeout(t)
      window.removeEventListener('resize', fix)
      window.removeEventListener('orientationchange', fix)
    }
  }, [map])
  return null
}

// 重置视图
function ResetButton({ onReset }) {
  const map = useMap()
  return (
    <button
      className="map-reset leaflet-control"
      onClick={() => { map.flyTo([29.35, 103.72], 9, { duration: 1 }); onReset() }}
      title="重置视图"
    >
      <RotateCcw size={16} />
    </button>
  )
}

/**
 * 美食与名人是"品类/籍贯"，本身没有单一精确坐标。
 * 这里按所属区县治所落点，并在同区县内做环形散开，避免标记完全重叠；
 * 弹窗内会注明"按所属区县示意"，不冒充精确坐标。
 */
function buildAnchors(list, radius = 0.012) {
  const out = []
  counties.forEach((c) => {
    const items = list.filter((x) => x.county === c.id)
    items.forEach((it, i) => {
      const n = items.length
      const ang = (i / n) * Math.PI * 2
      const r = n === 1 ? 0 : radius
      out.push({
        ...it,
        _lat: c.lat + r * Math.sin(ang),
        _lng: c.lng + r * Math.cos(ang),
        _anchor: true,
      })
    })
  })
  return out
}

export default function MapPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [pointType, setPointType] = useState('all')
  const [query, setQuery] = useState('')
  // 支持从智能体/详情页用 ?county=xxx 深链进入，自动选中并飞行定位
  const countyParam = searchParams.get('county')
  const initialCounty = counties.some((c) => c.id === countyParam) ? countyParam : null
  const [selectedCounty, setSelectedCounty] = useState(initialCounty)
  const geoLayerRef = useRef(null)

  // 五类点位数据：优先 API（含共建入库条目），失败回退本地 JSON
  const [relics] = useCatalog('relics')
  const [heritage] = useCatalog('heritage')
  const [scenic] = useCatalog('scenic')
  const [foods] = useCatalog('foods')
  const [figures] = useCatalog('figures')

  // 手机端地图置顶、区县列表在下方：点区县后把地图滚回视野，否则用户看不到飞行效果
  const pickCounty = (id) => {
    setSelectedCounty(id)
    if (window.innerWidth < 760) window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const foodAnchors = useMemo(() => buildAnchors(foods), [foods])
  const figureAnchors = useMemo(() => buildAnchors(figures, 0.016), [figures])

  // 搜索过滤点位
  const q = query.trim().toLowerCase()
  const match = useCallback((item) => {
    if (!q) return true
    const cname = counties.find(c => c.id === item.county)?.name || ''
    const hay = [item.name, item.desc, cname, item.level, item.category, item.title, item.dynasty]
      .filter(Boolean).join(' ')
    return hay.toLowerCase().includes(q)
  }, [q])
  const relicPoints = useMemo(() => relics.filter(match), [match, relics])
  const heritagePoints = useMemo(() => heritage.filter(match), [match, heritage])
  const scenicPoints = useMemo(() => scenic.filter(match), [match, scenic])
  const foodPoints = useMemo(() => foodAnchors.filter(match), [match, foodAnchors])
  const figurePoints = useMemo(() => figureAnchors.filter(match), [match, figureAnchors])

  const show = (t) => pointType === 'all' || pointType === t

  // 区县边界样式
  const geoStyle = (feature) => {
    const cid = adcodeToId[feature.properties.adcode]
    const active = cid === selectedCounty
    return {
      fillColor: active ? '#c9a961' : '#6fa0a6',
      fillOpacity: active ? 0.30 : 0.11,
      color: '#c9a961',
      weight: active ? 2.4 : 1.5,
      opacity: active ? 0.95 : 0.72,
    }
  }

  const onEachFeature = (feature, layer) => {
    layer.bindTooltip(feature.properties.name, { className: 'map-tooltip', direction: 'top' })
    layer.on({
      click: () => setSelectedCounty(adcodeToId[feature.properties.adcode]),
      mouseover: (e) => e.target.setStyle({ fillOpacity: 0.28, weight: 1.6 }),
      mouseout: (e) => geoLayerRef.current && geoLayerRef.current.resetStyle(e.target),
    })
  }

  // 区县条目上的资源总数（文物+非遗+景点+美食+名人）
  const countyTotal = (id) =>
    relics.filter(r => r.county === id).length +
    heritage.filter(h => h.county === id).length +
    scenic.filter(s => s.county === id).length +
    foods.filter(f => f.county === id).length +
    figures.filter(f => f.county === id).length

  // 窄屏标记：手机上不用 leaflet 原生气泡（窄屏里它的定位与宽度计算不可靠，
  // 会出现点不开或宽度塌成 0），改为自己渲染一张贴地图底部的卡片；宽屏保持原生气泡
  const [narrow, setNarrow] = useState(() => window.innerWidth < 760)
  const [active, setActive] = useState(null) // { kind, id }
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 760)
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
  }, [])

  // 由 { kind, id } 反查成卡片要用的统一字段（五类数据字段名不同，集中在这里对齐）
  const activeCard = useMemo(() => {
    if (!active) return null
    const pools = { relics, heritage, scenic, foods, figures }
    const it = (pools[active.kind] || []).find((x) => x.id === active.id)
    if (!it) return null
    const tag = {
      relics: it.level?.split('（')[0],
      heritage: it.level?.split('（')[0],
      scenic: it.grade,
      foods: it.category,
      figures: it.dynasty,
    }[active.kind]
    const to = {
      relics: `/detail/relics/${it.id}`,
      heritage: `/detail/heritage/${it.id}`,
      scenic: `/spot/scenic/${it.id}`,
      foods: `/spot/foods/${it.id}`,
      figures: `/spot/figures/${it.id}`,
    }[active.kind]
    const btn = {
      relics: '查看详细档案', heritage: '查看详细档案',
      scenic: '查看文旅详情', foods: '去尝鲜攻略', figures: '查看人物档案',
    }[active.kind]
    const note = {
      scenic: it.coordNote || '',
      foods: '美食按所属区县标注，点位为区县治所示意',
      figures: '人物按籍贯区县标注，点位为区县治所示意',
    }[active.kind]
    return {
      kind: active.kind,
      name: it.name,
      tag: tag || '',
      img: (it.images && it.images[0]) || it.image || '',
      desc: active.kind === 'figures'
        ? `${it.title || ''}　${it.desc.slice(0, 60)}……`
        : `${(it.desc || '').slice(0, 70)}……`,
      note: note || '',
      to,
      btn,
    }
  }, [active, relics, heritage, scenic, foods, figures])

  return (
    <div className="map-page">
      {/* 左栏 */}
      <aside className="map-sidebar">
        <div className="ms-head">
          <h1>乐山文化地图</h1>
          <p>11 区县 · {relics.length + heritage.length + scenic.length + foods.length + figures.length} 处文化点位</p>
        </div>

        <div className="ms-search">
          <Search size={16} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="搜索古迹、非遗、景点、美食、名人……"
          />
          {query && <button className="ms-search-clear" onClick={() => setQuery('')}><X size={14} /></button>}
        </div>

        <div className="ms-filter">
          {TYPES.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              className={pointType === key ? 'on' : ''}
              onClick={() => setPointType(key)}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        <div className="ms-legend">
          {TYPES.filter(t => t.key !== 'all').map(t => (
            <span key={t.key} className="ms-legend-item">
              <i style={{ background: { relics: '#c9a961', heritage: '#c04a3e', scenic: '#6fa0a6', foods: '#b07d4a', figures: '#7a6b8f' }[t.key] }} />
              {t.label}
            </span>
          ))}
        </div>

        <div className="ms-counties">
          {counties.map(c => (
            <div
              key={c.id}
              className={'ms-county' + (selectedCounty === c.id ? ' on' : '')}
              onClick={() => pickCounty(c.id)}
            >
              <span className="ms-county-name">{c.name}</span>
              <span className="ms-county-count">{countyTotal(c.id)} 项</span>
              <button
                className="ms-county-go"
                onClick={(e) => { e.stopPropagation(); navigate(`/county/${c.id}`) }}
                title="进入区县档案"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          ))}
        </div>
      </aside>

      {/* 右侧地图 */}
      <div className="map-stage">
        <div className="map-vtitle">嘉州舆图</div>
        <MapContainer
          center={[29.35, 103.72]}
          zoom={INITIAL_ZOOM}
          minZoom={7}
          maxZoom={16}
          scrollWheelZoom
          className="map-container"
          zoomControl={false}
          attributionControl={false}
        >
          <GeoJSON
            ref={geoLayerRef}
            key={selectedCounty || 'none'}
            data={geojson}
            style={geoStyle}
            onEachFeature={onEachFeature}
          />

          {show('relics') && relicPoints.map(r => (
            <Marker key={r.id} position={[r.lat, r.lng]} icon={ICON.relics} eventHandlers={{ click: () => narrow && setActive({ kind: 'relics', id: r.id }) }}>
              {!narrow && (<Popup className="map-popup" maxWidth={260} minWidth={240} autoPan={false}>
                <div className="map-pop">
                  <img src={r.images[0]} alt={r.name} />
                  <span className="map-pop-tag relic">{r.level.split('（')[0]}</span>
                  <h3>{r.name}</h3>
                  <p>{r.desc.slice(0, 110)}……</p>
                  <button className="map-pop-btn" onClick={() => navigate(`/detail/relics/${r.id}`)}>
                    查看详细档案 <ChevronRight size={14} />
                  </button>
                </div>
              </Popup>)}
            </Marker>
          ))}

          {show('heritage') && heritagePoints.map(h => (
            <Marker key={h.id} position={[h.lat, h.lng]} icon={ICON.heritage} eventHandlers={{ click: () => narrow && setActive({ kind: 'heritage', id: h.id }) }}>
              {!narrow && (<Popup className="map-popup" maxWidth={260} minWidth={240} autoPan={false}>
                <div className="map-pop">
                  <img src={h.images[0]} alt={h.name} />
                  <span className="map-pop-tag heritage">{h.level.split('（')[0]}</span>
                  <h3>{h.name}</h3>
                  <p>{h.desc.slice(0, 110)}……</p>
                  <button className="map-pop-btn" onClick={() => navigate(`/detail/heritage/${h.id}`)}>
                    查看详细档案 <ChevronRight size={14} />
                  </button>
                </div>
              </Popup>)}
            </Marker>
          ))}

          {show('scenic') && scenicPoints.map(s => (
            <Marker key={s.id} position={[s.lat, s.lng]} icon={ICON.scenic} eventHandlers={{ click: () => narrow && setActive({ kind: 'scenic', id: s.id }) }}>
              {!narrow && (<Popup className="map-popup" maxWidth={260} minWidth={240} autoPan={false}>
                <div className="map-pop">
                  <img src={s.image} alt={s.name} />
                  <span className="map-pop-tag scenic">{s.grade}</span>
                  <h3>{s.name}</h3>
                  <p>{(s.highlight || s.desc).slice(0, 110)}……</p>
                  {s.coordNote && <p className="map-pop-note">{s.coordNote}</p>}
                  <button className="map-pop-btn" onClick={() => navigate(`/spot/scenic/${s.id}`)}>
                    查看文旅详情 <ChevronRight size={14} />
                  </button>
                </div>
              </Popup>)}
            </Marker>
          ))}

          {show('foods') && foodPoints.map(f => (
            <Marker key={f.id} position={[f._lat, f._lng]} icon={ICON.foods} eventHandlers={{ click: () => narrow && setActive({ kind: 'foods', id: f.id }) }}>
              {!narrow && (<Popup className="map-popup" maxWidth={260} minWidth={240} autoPan={false}>
                <div className="map-pop">
                  <img src={f.image} alt={f.name} />
                  <span className="map-pop-tag food">{f.category}</span>
                  <h3>{f.name}</h3>
                  <p>{f.desc.slice(0, 110)}……</p>
                  <p className="map-pop-note">美食按所属区县标注，点位为区县治所示意</p>
                  <button className="map-pop-btn" onClick={() => navigate(`/spot/foods/${f.id}`)}>
                    去尝鲜攻略 <ChevronRight size={14} />
                  </button>
                </div>
              </Popup>)}
            </Marker>
          ))}

          {show('figures') && figurePoints.map(f => (
            <Marker key={f.id} position={[f._lat, f._lng]} icon={ICON.figures} eventHandlers={{ click: () => narrow && setActive({ kind: 'figures', id: f.id }) }}>
              {!narrow && (<Popup className="map-popup" maxWidth={260} minWidth={240} autoPan={false}>
                <div className="map-pop">
                  <img src={f.image} alt={f.name} />
                  <span className="map-pop-tag figure">{f.dynasty}</span>
                  <h3>{f.name}</h3>
                  <p>{(f.title || '') + '　' + f.desc.slice(0, 90)}……</p>
                  <p className="map-pop-note">人物按籍贯区县标注，点位为区县治所示意</p>
                  <button className="map-pop-btn" onClick={() => navigate(`/spot/figures/${f.id}`)}>
                    查看人物档案 <ChevronRight size={14} />
                  </button>
                </div>
              </Popup>)}
            </Marker>
          ))}

          <MapController selectedCounty={selectedCounty} />
          <MapResizer />
          <ResetButton onReset={() => setSelectedCounty(null)} />
        </MapContainer>

        {/* 手机端点位卡片：贴在地图底部。手机上不再用 leaflet 原生气泡——
            它靠内联样式定位，窄屏里强行改位置会导致宽度塌成 0（点不开） */}
        {narrow && activeCard && (
          <div className="map-sheet">
            <button
              className="map-sheet-close"
              onClick={() => setActive(null)}
              aria-label="关闭"
            >
              <X size={16} />
            </button>
            <img src={activeCard.img} alt={activeCard.name} />
            <div className="map-sheet-body">
              <span className={'map-sheet-tag ' + activeCard.kind}>{activeCard.tag}</span>
              <h3>{activeCard.name}</h3>
              <p>{activeCard.desc}</p>
              {activeCard.note && <p className="map-sheet-note">{activeCard.note}</p>}
              <button className="map-sheet-btn" onClick={() => navigate(activeCard.to)}>
                {activeCard.btn} <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}

        <div className="map-compass">
          <span className="map-compass-n">北</span>
          <span className="map-compass-needle" />
        </div>
      </div>
    </div>
  )
}
