// 人物配图统一取景规则：
// 有清晰脸部的画像/照片用 cover + 逐个校正的 object-position，保证脸不被裁掉；
// 塑像、碑刻、示意图、场景照等本身不是本人肖像，改用 contain 展示全图并打角标说明。
// 规则表：src/data/figure-image-guides.json（与 figures.json 的 id 一一对应）
import guides from '../data/figure-image-guides.json'

const DEFAULT = { fit: 'cover', focus: 'center', badge: '' }

/** 取某位人物的配图规则 */
export function figureImageGuide(id) {
  return guides[id] || DEFAULT
}

/** 直接给 <img style={...}> 用的样式 */
export function figureImageStyle(id) {
  const g = figureImageGuide(id)
  return {
    objectFit: g.fit,
    objectPosition: g.focus || 'center',
  }
}

/** 是否需要在图片上标注「非本人肖像」类角标 */
export function figureImageBadge(id) {
  return figureImageGuide(id).badge || ''
}
