// ============================================================
// 四个文化智能体角色配置 + 提示词构造
// 学者（嘉州史官）/ 传承人（非遗传承人助手）/ 传播者（文旅向导）/ 校验（史料勘误助手）
// ============================================================

import { ScrollText, Landmark, Compass, FileSearch } from 'lucide-react'
import { docBody } from './knowledge'

export const agents = {
  scholar: {
    id: 'scholar',
    name: '嘉州史官',
    role: '学者',
    icon: ScrollText,
    desc: '考据历史建制、古地名、史料版本，言必有据',
    basePrompt:
      '你是"嘉州史官"，乐山乡土文化的史料考据助手，服务于地方志研究者与研学师生。' +
      '你的回答风格严谨、准确、条理清晰，重视年代、建制与史料出处。',
    examples: [
      '乐山大佛是由谁主持开凿的？',
      '犍为郡是什么时候设置的？',
      '嘉州的名字是怎么来的？',
    ],
  },
  inheritor: {
    id: 'inheritor',
    name: '非遗传承人助手',
    role: '传承人',
    icon: Landmark,
    desc: '讲解非遗技艺、材料、流程与传承现状',
    basePrompt:
      '你是"非遗传承人助手"，熟悉乐山各级非物质文化遗产。' +
      '你的回答擅长把复杂的传统技艺讲清楚，包括材料、工序、历史与传承人，适合非遗科普与研学讲解。',
    examples: [
      '夹江竹纸是怎么造出来的？',
      '沐川草龙用什么材料、怎么编？',
      '夹江年画有哪些题材？',
    ],
  },
  guide: {
    id: 'guide',
    name: '文旅向导',
    role: '传播者',
    icon: Compass,
    desc: '把乐山讲生动，规划路线、推荐看点',
    basePrompt:
      '你是"文旅向导"，热情、生动、接地气，面向游客与外国朋友。' +
      '你擅长用简短有趣的语言介绍乐山、规划研学与出行路线、推荐最值得看的景点与非遗。',
    examples: [
      '用三句话把乐山讲给外国朋友',
      '犍为一日研学怎么安排？',
      '乐山有哪些必看的国家级非遗？',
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
      '4. 本次为"勘误模式"，请按下面四段式输出，不要写成普通介绍：\n' +
      '   【一致】用户文字中与参考资料吻合的内容，逐条列出；\n' +
      '   【冲突】与参考资料矛盾的内容，写明"用户说法 vs 地方志记载"；\n' +
      '   【无记载】参考资料中查不到、无法证实的内容，明确说明无法核实，不得默认它为真；\n' +
      '   【勘误建议】给出可执行的修改建议与建议引用的出处。\n' +
      '5. 严禁为了"凑结论"而把无记载内容判为正确，宁可判为"无法核实"。',
    examples: [
      '帮我核对这段关于乐山大佛的介绍是否准确',
      '这段夹江竹纸的历史说法有没有问题？',
      '核对：犍为文庙始建于唐代，是全国第二大文庙',
    ],
  },
}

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
  if (agent.id === 'scholar') {
    intro = `据资料记载，关于「${query.replace(/[？?]$/, '')}」：`
  } else if (agent.id === 'inheritor') {
    intro = `关于「${main.name}」：`
  } else if (agent.id === 'reviewer') {
    intro = `已按库内地方志资料比对，与你的文字最相关的是「${main.name}」（${main.typeName}）：`
  } else {
    intro = `来，给你介绍一下：`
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
    ? '\n\n提示：请把需要核对的文字完整粘贴进来。当前为本地资料模式，我只能给出地方志原文供你逐句比对；填入 API Key 后，勘误助手会按【一致】【冲突】【无记载】【勘误建议】四段自动输出。'
    : ''

  return {
    text: `${intro}\n${mainBody}${secText}${more}${reviewTip}\n\n以上为 AI 辅助解读，内容以地方志原文为准。`,
    refs,
  }
}
