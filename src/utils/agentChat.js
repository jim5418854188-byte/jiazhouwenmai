import { buildSystemPrompt, excerpt, localReply } from './agents'
import counties from '../data/counties.json'
import {
  countyIdsInQuery, countyNameOf, explicitOutside, findDoc, isLocalQuestion,
  questionIntent, refreshCommunityDocs, resolveQuestion, search,
} from './knowledge'
import { chatLLM } from './llm'

export function refPath(ref) {
  if (ref.type === 'routes') return '/study?route=' + encodeURIComponent(ref.id)
  if (ref.type === 'timeline') return '/history/' + ref.historyId
  if (ref.type === 'customs' || (ref.community && !['relics', 'heritage'].includes(ref.type))) {
    return /^https?:\/\//i.test(ref.source) ? ref.source : '/county/' + ref.county
  }
  const base = ['relics', 'heritage'].includes(ref.type) ? '/detail/' : '/spot/'
  return base + ref.type + '/' + encodeURIComponent(ref.id)
}

function shortAnswer(agent, raw, hasTopic) {
  const q = raw.replace(/[\s，。！？~,.!?～]/g, '')
  const review = agent.id === 'reviewer'
  if (/^(谢谢你?|好的|好哒|行|多谢|辛苦了|感谢|谢谢啦|收到|再见)$/.test(q)) {
    return '不客气，祝你在乐山玩得开心！'
  }
  if (/^(你好呀?|您好|嗨|哈喽|在吗|你好啊|hello|hi|早上好|你是谁|介绍一下自己|你[能会]做什么|你有[啥什]么?功能|怎么用|帮帮我|你好你是谁|你好你能做什么)$/i.test(q)) {
    return review
      ? '你好，我是史料勘误助手。贴一段乐山文史介绍，我会逐条标出哪些有依据、哪些有冲突、哪些还没查到。'
      : '你好！我可以查乐山文史、讲非遗、推荐当地小吃，也可以帮你排一条研学路线。你想先了解哪个地方？'
  }
  if (review && (/^(帮我|请|请帮我)?(核对|核实|勘误|检查|校对)(一下|这段话|这条资料)?$/.test(q)
      || /这段.{0,20}(介绍|说法|文字)(是否准确|有没有问题|对吗|是否正确)$/.test(q))) {
    return '请把要核对的原文贴过来，哪怕只有一句话也可以。我会把能证实、相互矛盾和暂时查不到的内容分开。'
  }
  if (/^(乐山|嘉州|推荐一下|有什么推荐|有什么推荐的|推荐|给点建议|随便推荐|我想去乐山)$/.test(q)) {
    return '想逛古迹、尝小吃，还是带孩子研学？告诉我从哪儿出发、有多少时间，我可以按你的节奏来排。'
  }
  if (/天气|今天.{0,6}下雨|实时路况|车票余票|实时客流/.test(q) && !/攻略|怎么安排|怎么玩/.test(q)) {
    return '我查不到实时天气、路况或余票。出发前请核对当天预报和官方公告。如果你担心下雨，可以告诉我所在区县，我帮你挑备选点位。'
  }
  if (!hasTopic && /^(?:附近|我附近|我周围|这附近|离我最近)/.test(q) && !countyIdsInQuery(q).length) {
    return '我看不到你的位置。你在乐山哪个街区或景点旁边？说一个附近的地标就行。'
  }
  return ''
}

// 引用以模型本轮明确使用的编号为准。坏编号、空内容、伪造链接均不作为可溯源答案展示。
export function citedReply(raw, refs) {
  if (typeof raw !== 'string' || !raw.trim() || /https?:\/\/|<think>|<script/i.test(raw)) return null
  const used = []
  let invalid = false
  const text = raw.trim().replace(/(?:\[|【)(?:资料|来源)?\s*(\d+(?:\s*[,，、]\s*\d+)*)\s*(?:\]|】)/g, (_, ids) =>
    ids.split(/[,，、]/).map((id) => {
      const doc = refs[Number(id) - 1]
      if (!doc) { invalid = true; return '' }
      if (!used.includes(doc)) used.push(doc)
      return '[' + (used.indexOf(doc) + 1) + ']'
    }).join(''))
  if (invalid || !text.replace(/\[\d+\]/g, '').trim()) return null
  if (!used.length && !/未(?:提供|记载|提及|收录|查到)|没(?:有)?(?:写|查到|找到|提到|提及|记载|收录)|无法(?:核实|确认|确定)|请(?:提供|补充|贴出)/.test(text)) return null
  return { text, refs: used }
}

const outside = '我主要查乐山市和下辖区县的资料。想聊当地的文史、非遗、小吃或研学路线，都可以问我。'

function relatedQuestions(refs, resolved) {
  const first = refs[0]
  if (!first) return []
  const area = countyNameOf(first.county) || '乐山'
  const topic = first.name.split('（')[0]
  const suggestions = {
    heritage: [topic + '有哪些工序？', area + '还有哪些非遗？'],
    figures: [topic + '和乐山有哪些故事？', area + '有哪些历史人物？'],
    routes: [area + '只有半天怎么安排研学？', area + '有什么特色小吃？'],
    foods: [area + '还有什么小吃？', area + '哪里适合逛逛？'],
    timeline: ['嘉州这个名字怎么来的？', '乐山有哪些历史人物？'],
    foodGuide: [area + '有什么清淡的小吃？', area + '半天游怎么玩？'],
  }
  const list = suggestions[first.type] || [topic + '有哪些历史故事？', area + '附近吃什么？']
  return list.filter((q) => q !== resolved)
}

// 不将欢迎语、资料全文、不相关的闲聊与失败问答塞进上游对话。
function conversation(history) {
  const turns = []
  for (let n = 1; n < history.length; n++) {
    const answer = history[n]
    if (answer.role !== 'assistant' || !answer.resolved || history[n - 1].role !== 'user') continue
    turns.push({ role: 'user', content: history[n - 1].text.slice(0, 900) },
      { role: 'assistant', content: answer.text.replace(/\[\d+\]/g, '').slice(0, 650) })
  }
  return turns.slice(-6)
}

function simple(text, more = {}) {
  return { text, refs: [], skipContext: true, ...more }
}

export async function answerQuestion({
  agent, question, history = [], context, configured, signal, onPreview, complete = chatLLM, refresh = refreshCommunityDocs,
}) {
  const raw = question.trim()
  if (explicitOutside(raw)) return simple(outside, { outOfDomain: true })
  const direct = shortAnswer(agent, raw, context || history.at(-1)?.resolved)
  if (direct) return simple(direct)
  if (agent.id === 'qa' && /乐山.*(?:多少|几个|哪些).{0,3}(?:区县|县区)/.test(raw)) {
    return simple('本站收录了乐山 ' + counties.length + ' 个区县的资料，包括' + counties.map((c) => c.name).join('、') + '。可以从数字地图进入各区县档案。')
  }
  await refresh()
  signal?.throwIfAborted()
  const pinned = context && findDoc(context.type, context.id)
  const resolved = resolveQuestion(raw, history, pinned)
  const i = questionIntent(resolved)
  const review = agent.id === 'reviewer'
  const places = countyIdsInQuery(resolved)
  const count = review || i.plan ? 4 : i.ticket ? 2 : 3
  let refs = search(resolved, 12)
  const pinRelevant = pinned && (!places.length || places.includes(pinned.county))
    && (resolved.includes(pinned.name) || (!i.food && (!refs.length || refs.some((d) => d.id === pinned.id))))
  if (pinRelevant && !(i.ticket && refs[0]?.ticket)) {
    refs = [pinned, ...refs.filter((d) => d.type !== pinned.type || d.id !== pinned.id)]
  }
  if (!pinRelevant && !isLocalQuestion(resolved, refs)) {
    if (/^(他|她|它|这里|那里|这个|还有|继续|再说|刚才|怎么去|门票)/.test(raw)) return simple('你指的是哪座景点、哪位人物或哪项技艺？告诉我名字，我就能接着查。')
    return simple(outside, { outOfDomain: true })
  }
  if (!pinRelevant && /^(还有|再来|换一|换几|换个)/.test(raw)) {
    const seen = new Set(history.slice(-6).flatMap((m) => (m.refs || []).map((d) => d.type + '/' + d.id)))
    const more = refs.filter((d) => !seen.has(d.type + '/' + d.id))
    if (refs.length && !more.length) return simple('这个范围里暂时没有更多没提过的条目了。要换个区县，还是把其中一条展开讲？', { resolved })
    refs = more
  }
  refs = refs.slice(0, count)
  if (!refs.length) return { ...localReply(agent, [], resolved), resolved }

  let result
  let fallback = false
  if (await configured) {
    signal?.throwIfAborted()
    const first = refs[0]
    const brief = excerpt(first, resolved)
    onPreview?.({ name: first.name, text: brief.length > 128 ? brief.slice(0, 126) + '…' : brief })
    const notes = resolved === raw ? '' : '\n本轮检索主题：' + resolved
    const messages = [
      { role: 'system', content: buildSystemPrompt(agent, refs, resolved) },
      ...conversation(resolved !== raw || /^(那|还|继续|再|换|它|这)/.test(raw) ? history : []),
      { role: 'user', content: raw + notes },
    ]
    try {
      const text = await complete(messages, signal, 'agent-qa')
      result = citedReply(text, refs)
      fallback = !result
    } catch (error) {
      if (signal?.aborted) throw error
      if (error.code === 'OUT_OF_DOMAIN') return simple(outside, { outOfDomain: true })
      fallback = true
    }
  }
  const reply = result || localReply(agent, refs, resolved)
  if (result && !review && i.mild && !/确认|核对|询问|问清/.test(reply.text)) {
    reply.text += '\n\n各家做法会有差别，点单时请确认馅料、辣油和蘸料。'
  }
  if (result && !review && /\d+\s*元/.test(reply.text) && !/当天|最新公告|参考价/.test(reply.text)) {
    reply.text += '\n\n价格仅供参考，请以当天公示为准。'
  }
  return {
    ...reply, resolved, mode: result ? 'model' : fallback ? 'fallback' : 'local',
    suggestions: review ? [] : relatedQuestions(reply.refs, resolved),
  }
}
