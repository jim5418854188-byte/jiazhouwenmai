import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { MapContainer, GeoJSON, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Search, ChevronRight, RotateCcw, X } from 'lucide-react'
import counties from '../data/counties.json'
import geojson from '../data/leshan-bound.json'
import customs from '../data/customs.json'
import timeline from '../data/timeline.json'
import { useCatalog } from '../api/catalog'
import 'leaflet/dist/leaflet.css'
import './MapPage.css'

const adcodeMap = {
  shizhong: 511102, shawan: 511111, wutongqiao: 511112, jinkouhe: 511113,
  qianwei: 511123, jingyan: 511124, jiajiang: 511126, muchuan: 511129,
  ebian: 511132, mabian: 511133, emeishan: 511181,
}
const adcodeToId = Object.fromEntries(Object.entries(adcodeMap).map(([k, v]) => [v, k]))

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
  relics: makeDot('#c9a961', 16),
  heritage: makeDot('#c04a3e', 16),
  scenic: makeDot('#6fa0a6', 16),
  foods: makeDot('#b07d4a', 13),
  figures: makeDot('#7a6b8f', 13),
}

const TYPES = [
  { key: 'all', label: '全部' },
  { key: 'relics', label: '文物' },
  { key: 'heritage', label: '非遗' },
  { key: 'scenic', label: '景点' },
  { key: 'foods', label: '美食' },
  { key: 'figures', label: '名人' },
]
const DOT_COLOR = { relics: '#c9a961', heritage: '#c04a3e', scenic: '#6fa0a6', foods: '#b07d4a', figures: '#7a6b8f' }

// 区县填色：明暗 × 冷暖各一组（明亮=宣纸米/青白，暗色=墨底赭金）
const MAP_COLORS = {
  spring: { fill: '#e6f3e4', fillOn: '#3f7c4a', line: '#a9d3ab', lineOn: '#2f6639' },
  summer: { fill: '#e2f1fb', fillOn: '#1779be', line: '#9ccbea', lineOn: '#0f5f96' },
  autumn: { fill: '#fbeadb', fillOn: '#b55427', line: '#e0b78f', lineOn: '#97451c' },
  winter: { fill: '#e8eef6', fillOn: '#46688c', line: '#b3c4d6', lineOn: '#334f6b' },
  night: { fill: '#3b2d21', fillOn: '#7a5230', line: '#8a6a44', lineOn: '#e0b479' },
}

// 右栏统计的固定顺序与标签（对齐预览版：文保/非遗/人物/民俗/美食/景区/大事）
const STAT_ROWS = [
  { k: 'relics', label: '文保' },
  { k: 'heritage', label: '非遗' },
  { k: 'figures', label: '人物' },
  { k: 'customs', label: '民俗' },
  { k: 'foods', label: '美食' },
  { k: 'scenic', label: '景区' },
  { k: 'timeline', label: '大事' },
]
const STAT_KEYS = STAT_ROWS.map(r => r.k)

const INITIAL_ZOOM = typeof window !== 'undefined' && window.innerWidth < 760 ? 8 : 9

const boundsOf = (id) => {
  const adcode = adcodeMap[id]
  const feat = geojson.features.find(f => f.properties.adcode === adcode)
  return feat ? L.geoJSON(feat).getBounds() : null
}

/** 初始把整幅 11 区县铺满地图卡（无底图舆图，边界自适应） */
function FitBounds() {
  const map = useMap()
  useEffect(() => {
    const run = () => {
      map.invalidateSize()
      const b = L.geoJSON(geojson).getBounds()
      if (b.isValid()) map.fitBounds(b, { padding: [8, 8] })
    }
    // 等容器拿到真实尺寸（进场门收起、字体加载后高度会变）再适配
    const t1 = setTimeout(run, 260)
    const t2 = setTimeout(run, 900)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [map])
  return null
}

function MapController({ selectedCounty }) {
  const map = useMap()
  useEffect(() => {
    if (!selectedCounty) {
      const b = L.geoJSON(geojson).getBounds()
      if (b.isValid()) map.flyToBounds(b, { padding: [8, 8], duration: 1 })
      return
    }
    const b = boundsOf(selectedCounty)
    if (b && b.isValid()) map.flyToBounds(b, { padding: [34, 34], duration: 1.1, maxZoom: 12 })
  }, [selectedCounty, map])
  return null
}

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

function ResetButton({ onReset }) {
  return (
    <button
      className="map-reset leaflet-control"
      onClick={onReset}
      title="重置视图"
    >
      <RotateCcw size={16} />
    </button>
  )
}

/**
 * 美食与名人是"品类/籍贯"，本身没有单一精确坐标。
 * 按所属区县治所落点并在同区县内环形散开，弹窗注明"示意"，不冒充精确坐标。
 */
function buildAnchors(list, radius = 0.012) {
  const out = []
  counties.forEach((c) => {
    const items = list.filter((x) => x.county === c.id)
    items.forEach((it, i) => {
      const n = items.length
      const ang = (i / n) * Math.PI * 2
      const r = n === 1 ? 0 : radius
      out.push({ ...it, _lat: c.lat + r * Math.sin(ang), _lng: c.lng + r * Math.cos(ang), _anchor: true })
    })
  })
  return out
}

export default function MapPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [pointType, setPointType] = useState('all')
  const [query, setQuery] = useState('')
  const countyParam = searchParams.get('county')
  const initialCounty = counties.some((c) => c.id === countyParam) ? countyParam : null
  const [selectedCounty, setSelectedCounty] = useState(initialCounty)
  const geoLayerRef = useRef(null)

  const [relics] = useCatalog('relics')
  const [heritage] = useCatalog('heritage')
  const [scenic] = useCatalog('scenic')
  const [foods] = useCatalog('foods')
  const [figures] = useCatalog('figures')

  // 季节：切换后重算区县填色（GeoJSON 靠 key 重建）
  const [season, setSeason] = useState(() => {
    const s = document.documentElement.dataset.season
    return MAP_COLORS[s] ? s : 'spring'
  })
  useEffect(() => {
    const onSync = (e) => setSeason(MAP_COLORS[e.detail] ? e.detail : 'spring')
    window.addEventListener('jz-season-sync', onSync)
    return () => window.removeEventListener('jz-season-sync', onSync)
  }, [])
  // 明暗：暗色下舆图换墨底色板（与季节无关，单独取一次）
  const [mode, setMode] = useState(() => (document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light'))
  useEffect(() => {
    const onMode = () => setMode(document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light')
    window.addEventListener('jz-mode-sync', onMode)
    return () => window.removeEventListener('jz-mode-sync', onMode)
  }, [])
  const mapKey = mode === 'dark' ? 'night' : season
  const mapColors = MAP_COLORS[mapKey]

  const pools = useMemo(
    () => ({ relics, heritage, scenic, foods, figures, customs, timeline }),
    [relics, heritage, scenic, foods, figures],
  )

  const pickCounty = (id) => {
    setSelectedCounty(id)
    if (window.innerWidth < 760) window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const foodAnchors = useMemo(() => buildAnchors(foods), [foods])
  const figureAnchors = useMemo(() => buildAnchors(figures, 0.016), [figures])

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

  const geoStyle = (feature) => {
    const cid = adcodeToId[feature.properties.adcode]
    const active = cid === selectedCounty
    return {
      fillColor: active ? mapColors.fillOn : mapColors.fill,
      fillOpacity: active ? 0.95 : 0.88,
      color: active ? mapColors.lineOn : mapColors.line,
      weight: active ? 2 : 1.2,
      opacity: active ? 1 : 0.8,
    }
  }

  const onEachFeature = (feature, layer) => {
    const cid = adcodeToId[feature.properties.adcode]
    layer.bindTooltip(feature.properties.name, {
      permanent: true,
      direction: 'center',
      className: 'map-label' + (cid === selectedCounty ? ' on' : ''),
      opacity: 1,
    })
    layer.on({
      click: () => setSelectedCounty(cid),
      mouseover: (e) => e.target.setStyle({ fillOpacity: cid === selectedCounty ? 1 : 0.98, weight: 1.6 }),
      mouseout: (e) => geoLayerRef.current && geoLayerRef.current.resetStyle(e.target),
    })
  }

  const countOf = (kind, id) => {
    const pool = pools[kind] || []
    return id ? pool.filter(x => x.county === id).length : pool.length
  }
  const countyTotal = (id) => STAT_KEYS.reduce((sum, k) => sum + countOf(k, id), 0)

  const barRows = useMemo(() => {
    const nums = STAT_ROWS.map(r => countOf(r.k, selectedCounty))
    if (!nums.some(n => n > 0)) return []
    const max = Math.max(...nums, 1)
    return STAT_ROWS.map((r, i) => ({
      k: r.k, label: r.label, n: nums[i],
      pct: Math.round((nums[i] / max) * 100),
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCounty, relics, heritage, scenic, foods, figures])

  const [narrow, setNarrow] = useState(() => window.innerWidth < 760)
  const [active, setActive] = useState(null)
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < 760)
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
  }, [])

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

  const selectedName = selectedCounty ? (counties.find(c => c.id === selectedCounty)?.name || '') : ''
  const totalPoints = relics.length + heritage.length + scenic.length + foods.length + figures.length

  return (
    <div className="pv">
      <h2 className="pv-sec">数字地图 · 11 区县</h2>
      <p className="pv-sub">
        基于乐山市真实行政边界 GeoJSON 绘制，{totalPoints} 处文化点位可按类型筛选。
        点选区县或右侧列表，地图飞到该区并显示真实资源分布。
      </p>

      <div className="map-toolbar">
        <div className="map-search">
          <Search size={16} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="搜索古迹、非遗、景点、美食、名人……"
          />
          {query && <button className="map-search-clear" onClick={() => setQuery('')} aria-label="清空"><X size={14} /></button>}
        </div>
        <div className="pv-tabs scroll" style={{ marginBottom: 0 }}>
          {TYPES.map(({ key, label }) => (
            <button key={key} className={pointType === key ? 'on' : ''} onClick={() => setPointType(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="map-legend">
        {TYPES.filter(t => t.key !== 'all').map(t => (
          <span key={t.key} className="map-legend-item">
            <i style={{ background: DOT_COLOR[t.key] }} />{t.label}
          </span>
        ))}
        <span className="map-legend-tip">点位为真实坐标；美食与人物按区县治所示意</span>
      </div>

      <div className="pv-map-layout">
        <div className="pv-map-box">
          <div className="map-stage">
            <MapContainer
              center={[29.35, 103.72]}
              zoom={INITIAL_ZOOM}
              minZoom={7}
              maxZoom={16}
              zoomSnap={0.1}
              zoomDelta={0.5}
              scrollWheelZoom
              className="map-container"
              zoomControl={false}
              attributionControl={false}
            >
              <GeoJSON
                ref={geoLayerRef}
                key={`${selectedCounty || 'none'}-${mapKey}`}
                data={geojson}
                style={geoStyle}
                onEachFeature={onEachFeature}
              />
              <FitBounds />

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

            {narrow && activeCard && (
              <div className="map-sheet">
                <button className="map-sheet-close" onClick={() => setActive(null)} aria-label="关闭">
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
          </div>
        </div>

        <aside className="pv-map-side">
          <div className="ctitle">{selectedName || '全域总览'}</div>
          <div className="chint">
            {selectedName ? '真实资源分布 · 点击其他区县切换' : '全市真实资源总览 · 点地图或下方列表选区县'}
          </div>

          <div className="map-stats">
            {barRows.length > 0 ? (
              <>
                {barRows.map(r => (
                  <div className="pv-bar-row" key={r.k}>
                    <div className="bl"><span>{r.label}</span><b>{r.n}</b></div>
                    <div className="pv-bar"><i style={{ width: `${r.pct}%` }} /></div>
                  </div>
                ))}
                <div className="map-stats-total">
                  <span>合计</span>
                  <b>{countyTotal(selectedCounty)} 条</b>
                </div>
              </>
            ) : (
              <div className="pv-hint">该区县暂无逐条归类数据，可在资源库按区县筛选查看。</div>
            )}
          </div>

          <div className="pv-map-note">
            数据来源：乐山市 11 区县真实行政边界；资源条数由项目内 7 类真实条目按区县字段统计得出。<br />
            标注点位仅含文物、非遗、景区、美食、人物五类；所有条目出处见「资源库」对应卡片。
          </div>
        </aside>
      </div>

      {/* 区县快捷切换：横排 chips，不占右栏统计的位置 */}
      <div className="map-county-strip">
        <span className="map-county-strip-label">区县切换</span>
        <div className="map-county-grid">
          {counties.map(c => (
            <div
              key={c.id}
              className={'map-county' + (selectedCounty === c.id ? ' on' : '')}
              onClick={() => pickCounty(c.id)}
              title={`${c.name} · ${countyTotal(c.id)} 条资源`}
            >
              <span className="nm">{c.name}</span>
              <button
                className="go"
                onClick={(e) => { e.stopPropagation(); navigate(`/county/${c.id}`) }}
                title="进入区县档案"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
