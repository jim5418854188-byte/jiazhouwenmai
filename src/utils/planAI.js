// ============================================================
// 二期：AI 只负责「把话说得更好听」，绝不参与选点、编店名、定价、编时间。
// 候选集由 planEngine 锁死；模型返回的字段经过白名单校验后才会合并。
// 无 key / 限流 / 域外 / 格式错误 一律自动降级回纯规则版，离线也能演示。
// ============================================================
import { chatLLM, fetchAIStatus } from './llm'
import { planForAI } from './planEngine'

const SYSTEM = `你是「嘉州文脉」平台的乐山乡土文化旅行编辑，只做文案润色。
严格规则：
1. 只能依据用户给出的候选站点清单改写标题、副标题和每站「为什么这样排」的一句话理由。
2. 禁止新增或改动任何店名、地名、区县、时间、价格、出处、营业提示；禁止编造事实。
3. 语气像乐山本地人在给朋友支招，克制、不浮夸，不用「必去」「天花板」「绝了」「最火」这类营销词。
4. 不要把「非遗活化＋潮流表达＋沉浸体验」写成口号，要落到具体动作上。
5. 只输出一个 JSON 对象，不要 Markdown 代码块、不要解释：
{"title":"不超过24字","subtitle":"不超过60字","reasons":{"站点id":"不超过70字"}}
reasons 的 key 必须原样使用清单里的 id，不认识的 id 不要输出。`

const cleanText = (v, max) => {
  let s = String(v || '')
    .replace(/<[^>]*>/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
  if (!s) return ''
  if (/广告|赞助|商务合作|保证|必去|天花板|绝了|最火|扫码|加微信|下单|优惠卷|优惠券/.test(s)) return ''
  return s.slice(0, max)
}

/** 严格白名单合并：只有 title / subtitle / reasons 会被采纳 */
export function applyAIWording(plan, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const title = cleanText(raw.title, 30)
  const subtitle = cleanText(raw.subtitle, 72)
  const ids = new Set((plan?.stops || []).map((s) => s.id))
  const reasons = {}
  if (raw.reasons && typeof raw.reasons === 'object') {
    for (const [k, v] of Object.entries(raw.reasons)) {
      if (!ids.has(k)) continue // 模型提到的陌生站点一律丢弃
      const t = cleanText(v, 90)
      if (t) reasons[k] = t
    }
  }
  if (!title && !subtitle && !Object.keys(reasons).length) return null
  return {
    ...plan,
    title: title || plan.title,
    subtitle: subtitle || plan.subtitle,
    stops: (plan.stops || []).map((s) => reasons[s.id] ? { ...s, reason: reasons[s.id], aiReason: true } : s),
    aiPolished: true,
  }
}

/** 从模型文本里抠出 JSON，容忍 ```json 包裹和前后废话 */
export function parseAIJson(text) {
  const s = String(text || '').trim()
  const a = s.indexOf('{')
  const b = s.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try { return JSON.parse(s.slice(a, b + 1)) } catch { return null }
}

export async function polishPlan(plan) {
  const payload = planForAI(plan)
  const messages = [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: `请为下面这份乐山活化方案润色文案，只改标题、副标题与每站理由，不得新增任何店名、时间或价格。\n候选清单（只能用这里的 id 和名字）：\n${JSON.stringify(payload)}`,
    },
  ]
  let text
  try {
    text = await chatLLM(messages)
  } catch (e) {
    const m = String(e?.message || '')
    // 离线预览 / 旧后端没部署代理 / 未配 key / 限流，统一给人话而不是状态码
    if (/404|无法连接|Failed to fetch|接口返回 5|NO_API_KEY|429|尚未配置/.test(m)) {
      throw new Error('服务端 AI 代理暂未接入或当前离线')
    }
    throw e
  }
  const parsed = parseAIJson(text)
  const next = applyAIWording(plan, parsed)
  if (!next) throw new Error('模型返回内容不可用，已保留规则版')
  return next
}

export async function planAIStatus() {
  try {
    const s = await fetchAIStatus()
    return !!(s && s.configured)
  } catch {
    return false
  }
}
