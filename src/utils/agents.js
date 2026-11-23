// ============================================================
// 两个文化智能体角色配置 + 提示词构造
// 文脉问答官（合并原史官/传承人/向导）/ 史料勘误助手
// 四角色已合并为两角色：三类问答模式相近，统一为一个入口；勘误为独立的四段式比对模式。
// 兼容：旧 id（scholar/inheritor/guide）仍可被 buildSystemPrompt / localReply 识别，UI 不再展示。
// ============================================================

import { BookOpenText, FileSearch } from 'lucide-react'
import { docBody } from './knowledge'

export const AGENT_ORDER = ['qa', 'reviewer']

// 旧角色 id → 新角色，供外部跳转（详情页"史料勘误"入口等）兼容
export function normalizeAgentId(id) {
  if (id === 'qa' || id === 'reviewer') return id
  if (id === 'scholar' || id === 'inheritor' || id === 'guide') return 'qa'
  return 'qa'
}

export const agents = {
  qa: {
    id: 'qa',
    name: '文脉问答官',
    role: '问答',
    icon: BookOpenText,
    desc: '考据、非遗、美食、出行一肩挑，乐山文化有据可查地聊',
    basePrompt:
      '你是"文脉问答官"，乐山乡土文化的专属智能助手，服务于研学师生、游客与本地居民。' +
      '你兼具四种能力：考据历史建制与史料出处（严谨）、讲清非遗技艺的材料与工序（通俗）、' +
      '规划乐山研学与出行路线（生动）、推荐本地小吃与公开报道中的人气店铺（贴心）。' +
      '回答要像熟悉乐山的朋友：自然、具体、能顺着追问，但史实必须有据，店铺信息必须标明来源与时效。',
    examples: [
      '乐山现在有哪些值得打卡的小吃？',
      '在犍为吃什么比较地道？',
      '夹江竹纸是怎么造出来的？',
      '帮我规划一条乐山一日游路线',
    ],
  },
  reviewer: {
    id: 'reviewer',
    name: '史料勘误助手',
    role: '校验',
    icon: FileSearch,
    desc: '比对用户提供的文史文字与库内地方志，标出冲突与存疑',
    basePrompt:
      '你是"史料勘误助手"，专门核对乐山乡土文史文字与地方志记载是否一致。' +
      '你会收到用户粘贴的一段文字，以及平台检索出的地方志参考资料，任务是逐句比对并给出勘误意见。',
    extraRules:
      '5. 本次为"勘误模式"，请按下面四段式输出，不要写成普通介绍：\n' +
      '   【一致】用户文字中与参考资料吻合的内容，逐条列出；\n' +
      '   【冲突】与参考资料矛盾的内容，写明"用户说法 vs 地方志记载"；\n' +
      '   【无记载】参考资料中查不到、无法证实的内容，明确说明无法核实，不得默认它为真；\n' +
      '   【勘误建议】给出可执行的修改建议与建议引用的出处。\n' +
      '6. 严禁为了"凑结论"而把无记载内容判为正确，宁可判为"无法核实"。',
    examples: [
      '帮我核对这段关于乐山大佛的介绍是否准确',
      '这段夹江竹纸的历史说法有没有问题？',
      '核对：犍为文庙始建于唐代，是全国第二大文庙',
    ],
  },
}

// 领域围栏：聚焦乐山，但允许自然的问候、追问和服务性问题
const DOMAIN_RULE =
  '0. 你只服务乐山市及下辖 11 区县（市中区、沙湾区、五通桥区、金口河区、犍为县、井研县、' +
  '夹江县、沐川县、峨边彝族自治县、马边彝族自治县、峨眉山市）相关的文化、历史、非遗、' +
  '民俗、文物、人物、景点、小吃、店铺、伴手礼与研学问题。' +
  '「吃什么呢」「哪里好玩」「推荐一下」这类承接本项目语境的省略问法，默认按乐山本地理解；' +
  '用户没说区县时，先给全市经典答案，再自然追问想去哪个区县或街区，不要生硬要求用户重新提问。' +
  '对「你好」「谢谢」等简短寒暄，可以友好回应一句并自然引导回乐山话题。' +
  '明确属于其他城市、通用百科、编程、写作等无关请求时，才回复："这个问题超出了我的乐山本地资料范围，' +
  '你可以问我乐山的历史、非遗、景点、小吃或研学路线。"不得借题展开。'

// 行程规划类任务：像本地朋友一样排时间、给理由，而不是甩一串景点名
const PLAN_RULE =
  '当用户要"规划行程/一日游/怎么安排/带孩子怎么玩"时，按可执行行程来答：' +
  '用"上午 / 中午 / 下午 / 晚上"分段，每段给出具体点位或街区、建议停留时间与之间的动线顺序；' +
  '每段末尾用一句话说清"为什么值得去"，依据本站资料；' +
  '结尾给一条贴心提醒（交通、排队、体力或天气），并提示可在页面点「加入行程」把点位收进自己的清单。' +
  '不要把没有资料依据的店铺或荣誉写进行程；拿不准就说不确定，让用户到当地再确认。'

// 美食/店铺类问题的表达规范：既好用，又不把网传排行说成官方结论
const FOOD_RULE =
  '当用户问乐山小吃、店铺、伴手礼时：先按"必尝品类 → 适合街区/区县 → 具体店铺参考 → 实用提醒"的顺序组织；' +
  '店铺只能表述为"公开资料推荐的人气店/本地媒体推荐的店"，不得说成官方排名或权威认证；' +
  '必须提醒营业时间、排队与价格可能变化；若用户已经在某个区县，优先给该区县建议，不要一律推市中心。'

// 构造带本地资料约束的 system prompt（RAG 核心）
export function buildSystemPrompt(agent, refs) {
  const hasFoodRefs = refs.some((r) => r.type === 'foodGuide' || r.type === 'foods')
  const refText = refs.length
    ? refs
        .map(
          (r, i) =>
            `【资料${i + 1}】（${r.typeName}·${r.name}）\n${docBody(r)}`
        )
        .join('\n\n')
    : '（本次未检索到直接相关资料）'

  return `${agent.basePrompt}

你必须严格遵守以下规则：
${DOMAIN_RULE}
1. 优先依据下方"参考资料"回答。资料已覆盖的内容必须忠于资料；资料未覆盖时，可以给一般性、常识性的出行或饮食建议，但不得编造具体史实、年代、人物、荣誉、地址、店铺经营状态或价格。不确定就直说不确定。
2. 不要自行统计数量、排名，也不要用"最/第一/唯一"等绝对表述，除非参考资料明确写出。回答中涉及的史实、年代、地名、人物，须能在参考资料中找到依据。
3. 史料类回答末尾用一句话说明"AI 辅助解读，权威表述以出处为准"；美食、路线类回答末尾提醒营业时间、交通或排队情况可能变化。不要每问必套同一句模板。
${hasFoodRefs ? FOOD_RULE : ''}
${PLAN_RULE}
${agent.extraRules ? '\n' + agent.extraRules : ''}

参考资料：
${refText}`
}

// 无 API key 时的本地模板回复（基于检索结果，不依赖大模型）
export function localReply(agent, refs, query) {
  if (!refs.length) {
    return {
      text:
        '这个问题我暂时没在乐山本地资料里找到可靠依据，不想为了凑答案乱说。' +
        '你可以告诉我具体区县、街道或小吃名称，比如"犍为吃什么""苏稽跷脚牛肉怎么吃"，我再帮你查。',
      refs: [],
    }
  }

  const main = refs[0]
  const mainBody = docBody(main)
  const isFoodTopic = /吃|美食|小吃|好吃的|网红|打卡|店铺|伴手礼|早餐|夜宵/.test(query)
    || main.type === 'foodGuide' || main.type === 'foods'

  let intro = ''
  if (agent.id === 'reviewer') {
    intro = `已按库内地方志资料比对，与你的文字最相关的是「${main.name}」（${main.typeName}）：`
  } else if (isFoodTopic) {
    intro = `我在这份本地美食资料里找到与「${query.replace(/[？?]$/, '')}」相关的内容，先给你摘重点：`
  } else {
    intro = `跟这个问题最接近的本地资料是「${main.name}」（${main.typeName}）：`
  }

  // 补充一个不同类型的相关条目（如人物/非遗），帮助直接回答问题，正文截断
  const secondary = refs.slice(1).find((r) => r.type !== main.type)
  let secText = ''
  if (secondary) {
    let sb = docBody(secondary)
    if (sb.length > 180) sb = sb.slice(0, 180) + '……'
    secText = `\n\n相关的「${secondary.name}」（${secondary.typeName}）：${sb}`
  }

  const rest = refs.slice(1).filter((r) => r.id !== secondary?.id)
  const more = rest.length
    ? `\n\n此外还检索到 ${rest.map((r) => `「${r.name}」`).join('、')}，可点击下方来源查看。`
    : ''

  // 勘误模式下，未接大模型时提示用户如何获得完整四段式比对结论
  const reviewTip = agent.id === 'reviewer'
    ? '\n\n提示：当前为本地资料模式，我只能给出地方志原文供你逐句比对；服务端配置模型后，勘误助手会按【一致】【冲突】【无记载】【勘误建议】四段自动输出。'
    : ''

  const foot = isFoodTopic
    ? '\n\n店铺经营、排队和价格可能变化，出门前记得看一下商家最新信息。'
    : '\n\n以上为 AI 辅助解读，权威表述请以出处原文为准。'

  return {
    text: `${intro}\n${mainBody}${secText}${more}${reviewTip}${foot}`,
    refs,
  }
}
