# 项目长期笔记：jiazhou-wenmai（嘉州文脉）

## 竞赛身份
全称：嘉州文脉·乐山乡土文化智能数字地图平台。赛道：互联网+（红旅/文创/乡村振兴）、挑战杯大挑、小挑、三创赛、国创赛。
边界铁律：只做乐山市 11 区县，不扩张。核心：交互式地图 + 多角色 RAG 文化智能体 + 乡土研学。

## 模块进度（验收以用户需求为准）
- 模块0 基础基座 ✅100%（含 /library 分类资源库）
- 模块1 研学教育 ✅100%（**8 条路线覆盖 8/11 区县**：犍为/夹江/金口河/市中/沙湾/峨眉山/马边/沐川；站点/任务卡/测验/笔记 + 综合闯关 + 二维码分享）
- 模块2 AI智能体 ✅100%（史官/传承人/文旅向导/勘误四角色 + 悬浮窗 + 详情页绑定 + 直连用户 DeepSeek）
- 模块3 社区共建 ✅一期闭环：/contribute 提交 + /review 编辑部审核台（pending→checking→passed/rejected 状态机 + 驳回须写理由 + 审核意见提交者可见 + 导出JSON + 已入库成果展示）。二期接后端时只需把 load/persist 换成 API 并加登录权限，状态机与 UI 可复用。
- 模块4 多端导出 ✅基本完成（H5/PDF手册/海报/分享）
- 模块5 管理后台 ✅一期已建：/admin 数据总览看板（数字由 JSON 实时统计）+ AdminGate 演示鉴权（口令 jiazhou2026，登录卡明确标注「非安全措施」）；审核台在 /admin/review（旧 /review 用 Navigate 重定向）。用户端 /contribute 保持免登录——不给共建加门槛。二期换真登录（JWT+角色）+ 内容录入 + 用户管理。
- 模块6 拓展增值（二期）：3D非遗展厅/文创联动
一期=React+静态JSON+API；二期=后端+MySQL+向量库。

## 技术栈
React19 + Vite8 + react-router7 + framer-motion + lucide-react + leaflet。纯手写 CSS。脚本 dev/build/preview/lint(oxlint)。

## 关键约定
- 数据全放 src/data/*.json，每条必须带 source 出处链接。
- 每条必须有图：item.images[0]/f.image 无空值容错，留空破图；无实拍用水墨插画+imageNote，绝不可称插画为史料照片。
- 人物配图：一人一图，古代优先传世画像/拓本/塑像；能找到真实影像则换真实图并标"实拍/历史照片"；仅无存世影像才保留水墨示意图并注明。换图只改 figures.json 的 image 指向，绝不动旧图文件。
- 坐标 lat/lng 取自高德，新补马边等条目为估算待复核。
- 字段取值：relics.level（全国重点/省级/市级/A级景区）、heritage.level（国家级/省级/市级）。
- 页面级 CSS 同名同目录。
- 品牌标识：左上角为**朱红印章内「乐山」双字**（SVG text + serif，26px；原创、可自由使用）。过程：先自绘大佛坐像剪影被用户否掉（"不喜欢这一个"，嫌具象），遂给 4 个候选（峨眉山峦 / 三江汇流 / 乐字印章 / 乐山双字），**用户选方案 4 双字**。乐山市官方城市 LOGO（2025 发布，"我心向往 乐山乐山"）配套《城市形象标识应用规范》，**不可擅用**；再要"乐山 logo"走原创方案，别扒官方/第三方标识。审美类改动先给候选再实施，别盲改。

## 数据规模（2026-10-31）
11 区县 / relics29 / heritage32 / figures30 / customs17 / timeline63 / scenic26 / foods23 / routes8 = 235 条 + quiz39。七类覆盖 11 区县无空块，偏薄：五通桥9、峨眉山13、沐川14。研学路线覆盖 8/11（未覆盖：五通桥/井研/峨边）。
权威源：乐山市文化馆 lsswhg.org.cn、市中区新闻网 szq.leshan.cn、峨眉山佛教网 emsfj.com、各区县门户。⚠️ 四川省情网 scdfz.org.cn 已失效，旧链接统一换 scsqw.cn（curl 验 200）。

## 目录速查（详见各文件）
App.jsx 13 路由。utils/knowledge.js（RAG检索层，8类，search/searchAll/findDoc/docBody）、utils/llm.js（DeepSeek 真连，key 优先级 localStorage→.env.local VITE_DEEPSEEK_API_KEY，无则降级）、utils/agents.js（4角色人格+buildSystemPrompt）。
components：AIWidget（悬浮印章球，/ai 页隐藏）、Layout（滑动标签条导航，无汉堡）、CircularCarousel（3D轮播，10张本站实景兜底）、StudyPoster（Canvas 海报+二维码）。
pages：Home/Fengwu/Travel/Map/Study/Search/Library/Figures/Contribute/Timeline/AI/County/Detail。

## ⚠️ 操作禁忌
- 禁止直接 `vite build` 清空 dist，重建须换输出目录或先备份。
- 移动端导航不可用汉堡，必须横向滑动标签条。
- 清理 public/images 前必须先 grep 引用（曾误删 train_cut.png）。
- 给 flex item 设 height 前先查它的 flex-basis：列向（column）容器里 `flex:1` 的 basis 为 0，会压过 height 让高度塌成 0（2026-11-01 文化地图页手机端因此整个地图不可见，修法是在响应式里加 `flex:none`）。布局改动（order/height/flex）必须验证实际渲染，不能只凭 CSS 推断。

## 移动端偏好
盲改易过犹不及；用户没点名具体别扭页面时只做共性补强（overflow-x:hidden 兜底、内边距收紧），被点名再做精修。
- 2026-11-01 用户点名「文化地图手机端不适配」→ 已精修 /map（16d5d82）：手机端地图置顶（CSS order 换位，不动 DOM）、区县列表改横向 chips 取消嵌套滚动、筛选横滑单行、弹窗自适应窄屏、窄屏初始 zoom 8、点区县自动滚回顶部；中屏 761–1024px 导航两行时 .map-page 高度补偿为 calc(100vh - 104px)。通用经验：手机端调区块顺序优先用 CSS order；忌"页面滚动套内部滚动区"；地图页必须置顶且点选后要滚回视野。手机端点位详情已改为**自绘底部卡片 .map-sheet**（不再是 leaflet 弹窗）：narrow/active state + Marker `eventHandlers.click` 触发 + Popup 条件渲染 `{!narrow && …}`（宽屏零回归），Popup 统一 autoPan={false}。⚠️ 切勿再用 CSS 覆盖 .leaflet-popup 的定位/transform 去做定制——popup pane 是 shrink-to-fit 容器，`left+right+width:auto` 会循环依赖导致宽度塌成 0、表现为"点不开"；第三方组件的定制要自绘组件，别劫持其内部 DOM 与内联样式。

## 当前 git 状态
最新存档 a7de44c（研学扩容 4→8 线）← 8de9751（手机端适配+env回退）← 3cce101 ← 0a7969a ← e7e0a23 ← 9f41d34。用户不熟悉命令行，靠存档点回滚，每次介入先查 git 状态。

## 协作方式
用户豆包↔我交替开发，读写同一份磁盘文件。交接须给当前文件原文而非"接着改"。解释技术用生活比喻（照相簿/存档点），明确操作是否可逆、文件是否移动。

## 研学路线约束（2026-10-31 实测）
站点只能用 relics / heritage / scenic 三类——customs 与 foods 全部条目无 lat/lng（foods/figures 本就无单一坐标，由 MapPage 按区县治所散开），站点引用它们会缺坐标。站点坐标直接沿用源条目真实值，禁止手抄。峨眉山仅 3 个可用站点（relics emei-mountain 与 scenic emeishan 属同实体同坐标，不可同线使用）。

## 当前待办（2026-10-31 23:40）
- 研学未覆盖：五通桥（仅 9 条、有坐标站点只有 3 个，需先补数据才能成线）、井研、峨边
- 数据仍偏薄：五通桥 9 / 峨眉山 13 / 沐川 14
- 马边等新补条目 lat/lng 为估算值，待高德实点复核
- 根目录 8 个 dist-* 临时构建目录堆积，物理清理需用户授权
- 社区共建审核台（模块3）仍为二期

## 安全提醒
⚠️ 用户 DeepSeek key 曾在聊天明文暴露（sk-23a9…bf36），建议用户在 DeepSeek 平台轮换。.env.local 存 key，gitignore 排除，不入库不硬编码。
