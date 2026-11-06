// 研学圈论坛版块（与后端 server/src/index.js 的 BOARDS 保持一致）
export const BOARDS = [
  { id: 'jianwen', name: '研学见闻', desc: '实地走访的感受与记录' },
  { id: 'wenda', name: '路线问答', desc: '路线、交通、预约相关提问' },
  { id: 'yingxiang', name: '影像记录', desc: '照片、速写与影像作品' },
  { id: 'zatan', name: '自由交流', desc: '其他与乐山研学有关的话题' },
]

export const BOARD_LABEL = Object.fromEntries(BOARDS.map((b) => [b.id, b.name]))
