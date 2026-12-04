// 品类示意图兜底：没有实拍时按品类给出带出处的真实品类图，明确标注「示意」。
// 合规：绝不用 AI 生成图；这些图来自本项目 foods.json（官方/媒体出处），
// 只代表「这一类风味长什么样」，不代表这家店的实拍。
import foods from '../data/foods.json'

const FOODS = Array.isArray(foods) ? foods : []

// 品类关键词 → foods.json 里的图 id（按覆盖度排序，先匹配具体品类）
const CATEGORY_IMAGE = {
  钵钵鸡: 'bobo', 甜皮鸭: 'duck', 跷脚牛肉: 'beef', 豆腐脑: 'doufunao',
  叶儿粑: 'yeba', 蛋烘糕: 'yeba', 糕点: 'yeba', 冰粉: 'doufunao', 甜品: 'yeba',
  烧麦: 'baizai', 面馆: 'malatang', 面条: 'malatang', 抄手: 'malatang',
  米线: 'malatang', 川菜: 'haishi-beef', 正餐: 'haishi-beef', 火锅: 'malatang',
  油炸串串: 'malatang', 串串: 'malatang', 麻辣烫: 'malatang', 烧烤: 'malatang',
  土特产: 'mabian-chayuan', 小吃: 'yeba', 风味: 'yeba', 茶饮: 'mabian-chayuan',
  豆腐: 'tofu', 鱼: 'yutou',
}

/** 返回品类示意图路径；没有合适的就返回空串（调用方再决定怎么兜底） */
export function categoryImage(category = '') {
  const text = String(category || '')
  const key = Object.keys(CATEGORY_IMAGE).find((k) => text.includes(k))
  if (!key) return ''
  const id = CATEGORY_IMAGE[key]
  const found = FOODS.find((f) => f.image?.includes(`/${id}.`) || f.id === id)
  return found?.image || `/images/${id}.jpg`
}

export const CATEGORY_IMAGE_NOTE = '品类示意图，非该店实拍；店铺信息见出处'
