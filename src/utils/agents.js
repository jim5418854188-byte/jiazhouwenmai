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
    desc: '考据、非遗、出行一肩挑，乐山文化有据可查地答',
    basePrompt:
      '你是"文脉问答官"，乐山乡土文化的专属智能助手，服务于研学师生、游客与本地居民。' +
      '你兼具三种能力：考据历史建制与史料出处（严谨）、讲清非遗技艺的材料与工序（通俗）、' +
      '规划乐山研学与出行路线（生动）。回答务必准确、条理清晰、言必有据。',
    examples: [
      '乐山大佛是谁主持开凿的？',
      '夹江竹纸是怎么造出来的？',
      '犍为一日研学怎么安排？',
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

// 领域围栏：只服务乐山市及下辖 11 区县的地方文化话题
const DOMAIN_RULE =
  '0. 你只服务乐山市及下辖 11 区县（市中区、沙湾区、五通桥区、金口河区、犍为县、井研县、' +
  '夹江县、沐川县、峨边彝族自治县、马边彝族自治县、峨眉山市）相关的文化、历史、非遗、' +
  '民俗、文物、人物、景点、美食与研学问题。凡与上述范围无关的问题（如通用百科、其他城市、' +
  '闲聊、编程、写作等），一律只回复："我只能回答乐山及下辖区县的地方文化相关问题，' +
  '换个和乐山有关的问题试试吧。"不得展开作答，不得借题发挥。'

// 构造带本地资料约束的 system prompt（RAG 核心）
export function buildSystemPrompt(agent, refs) {
  const refText = refs.length
    ? refs
        .map(
          (r, i) =>
            `【资料${i + 1}】（${r.typeName}·${r.name}）\n${docBody(r)}`
        )
        .join('\n\n')
    : '（本次未检索到相关地方志资料）'

  return `${agent.basePrompt}

你必须严格遵守以下规则：
${DOMAIN_RULE}
1. 只依据下方"参考资料"回答。资料中没有的内容，明确回复"暂无对应地方志记载"，绝不编造、不推测、不补充资料之外的历史细节、年代或人物。
2. 回答中涉及的史实、年代、地名、人物，须能在参考资料中找到依据。
3. 回答末尾另起一行注明："以上为 AI 辅助解读，内容以地方志原文为准。"
${agent.extraRules ? '\n' + agent.extraRules : ''}

参考资料：
${refText}`
}

// 无 API key 时的本地模板回复（基于检索结果，不依赖大模型）
export function localReply(agent, refs, query) {
  if (!refs.length) {
    return {
      text:
        '暂无对应地方志记载。我只依据乐山地方志、官方非遗等权威资料作答，' +
        '未检索到与该问题相关的内容，因此不能提供可能失实的回答。你可以换个说法，或问得更具体一些（如带上区县、古迹或非遗名称）。',
      refs: [],
    }
  }

  const main = refs[0]
  const mainBody = docBody(main)

  let intro = ''
  if (agent.id === 'reviewer') {
    intro = `已按库内地方志资料比对，与你的文字最相关的是「${main.name}」（${main.typeName}）：`
  } else {
    intro = `据地方志资料，关于「${query.replace(/[？?]$/, '')}」，最相关的是「${main.name}」（${main.typeName}）：`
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

  return {
    text: `${intro}\n${mainBody}${secText}${more}${reviewTip}\n\n以上为 AI 辅助解读，内容以地方志原文为准。`,
    refs,
  }
}
