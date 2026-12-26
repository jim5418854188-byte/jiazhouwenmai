import { validPoint } from './study-places.mjs'

// 静态地图的 URL 有长度限制。沿实际路网保留拐弯、每段首尾，绝不以两站直线补缺失路段。
function simplify(path, tolerance) {
  const keep = new Set([0, path.length - 1])
  const stack = [[0, path.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [x, y] = path[a].xy
    const dx = path[b].xy[0] - x, dy = path[b].xy[1] - y
    const length2 = dx * dx + dy * dy || 1
    let furthest = tolerance * tolerance, pivot = null
    for (let i = a + 1; i < b; i++) {
      const px = path[i].xy[0] - x, py = path[i].xy[1] - y
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / length2))
      const distance2 = (px - dx * t) ** 2 + (py - dy * t) ** 2
      if (distance2 > furthest) { furthest = distance2; pivot = i }
    }
    if (pivot !== null) {
      keep.add(pivot)
      stack.push([a, pivot], [pivot, b])
    }
  }
  return path.filter((_, i) => keep.has(i)).map((p) => p.point)
}

function mapPaths(legs) {
  const segments = []
  let last = null
  for (const leg of legs) {
    if (!leg?.line?.length) { last = null; continue }
    const path = leg.line.map((point) => ({ point, xy: point.split(',').map(Number) }))
    const start = path[0].xy
    const continuation = last && Math.hypot(start[0] - last[0], start[1] - last[1]) < 0.0004
    if (!continuation) segments.push([])
    segments.at(-1).push(path)
    last = path.at(-1).xy
  }
  if (!segments.length || segments.length > 4) return ''
  for (let tolerance = 0.00003; tolerance < 0.05; tolerance *= 1.7) {
    const shapes = segments.map((s) => s.flatMap((leg) => simplify(leg, tolerance)))
    if (shapes.reduce((sum, s) => sum + s.length, 0) <= 200) {
      return shapes.map((p) => '6,0x047A83,0.9,,:'.concat(p.join(';'))).join('|')
    }
  }
  return ''
}

export function roadLine(steps) {
  const points = []
  for (const s of steps) {
    if (typeof s.polyline !== 'string' || !s.polyline) return []
    for (const point of s.polyline.split(';')) {
      if (!validPoint(point)) return []
      if (point !== points.at(-1)) points.push(point)
    }
  }
  return points.length > 1 ? points : []
}

export async function studyMap(places, legs, request) {
  const markers = places.map((p, i) => p && 'mid,' + (i ? '0xA5452D' : '0x047A83') + ',' +
    (i === 9 ? 'A' : i + 1) + ':' + p.location).filter(Boolean).join('|')
  if (!markers) return null
  const paths = mapPaths(legs)
  const params = { size: '800*370', markers, ...(paths ? { paths } : {}) }
  if (places.filter(Boolean).length === 1) params.zoom = '15'
  try {
    const response = await request('v3/staticmap', params)
    const mime = response.headers.get('content-type')?.split(';')[0]
    if (!response.ok || !['image/png', 'image/jpeg'].includes(mime)) {
      await response.body?.cancel()
      return null
    }
    const image = Buffer.from(await response.arrayBuffer())
    if (!image.length || image.length > 2500000) return null
    return { src: 'data:' + mime + ';base64,' + image.toString('base64'), hasPaths: !!paths }
  } catch { return null }
}
