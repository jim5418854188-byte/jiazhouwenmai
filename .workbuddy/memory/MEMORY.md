# 项目长期笔记：jiazhou-wenmai（嘉州文脉）

## 竞赛身份
全称：嘉州文脉·乐山乡土文化智能数字地图平台。赛道：互联网+（红旅/文创/乡村振兴）、挑战杯大挑、小挑、三创赛、国创赛。
边界铁律：只做乐山市 11 区县，不扩张。核心：交互式地图 + 多角色 RAG 文化智能体 + 乡土研学。

## 模块进度（验收以用户需求为准）
- 模块0 基础基座 ✅100%（含 /library 分类资源库）
- 模块1 研学教育 ✅100%（**11 条路线覆盖 11/11 区县**：犍为/夹江/金口河/市中/沙湾/峨眉山/马边/沐川/五通桥/井研/峨边；站点/任务卡/测验/笔记 + 综合闯关 + 二维码分享 + 研学手册）
- 模块2 AI智能体 ✅100%（史官/传承人/文旅向导/勘误四角色 + 悬浮窗 + 详情页绑定 + 直连用户 DeepSeek）
- 模块3 社区共建 ✅二期闭环已完成（2026-11-04）：/contribute 提交 POST `/api/submissions`（匿名免登录落库，status=pending）→ /admin/review 审核台 GET 列表(auth) + PATCH 改状态(auth, role=admin，驳回须写 reviewNote，reviewerId+reviewedAt 记录)。状态机 pending→checking→passed/rejected + 审核意见提交者可见，前端逻辑复用一期。用户端 /contribute 仍免登录——不给共建加门槛。
- 模块4 多端导出 ✅100%（H5/海报/二维码/浏览器打印PDF + **服务端生成研学手册HTML/离线包/分享卡片SVG**，研学页三个下载入口；2026-11-06 P1 补齐。真·PDF 仍需嵌中文字体，故用自包含 HTML + 打印）
- 模块5 管理后台 ✅二期已接真后端：AdminGate 真登录（JWT + `role==='admin'` 放行）；/admin 看板 `GET /api/admin/stats` 实时统计；审核台 /admin/review（含「线索审核 / 研学动态」两个 tab）。自注册 + 账号管理齐备；**超级管理员已改为手机号 `13540920378`（唯一 isSuper），演示账号 admin/wenmai 已从 UI、seed 与运行库清除**（2026-11-05，口令仅存后端 bcrypt，UI 不展示）。
- 模块6 拓展增值（二期）：3D非遗展厅/文创联动（⬜未做）
- 模块7 研学圈/个人中心 ✅二期完成（2026-11-06 P1）：一期 /profile 头像昵称+我的动态、/circle 信息流、发动态最多9图、审核后公开、审核台第二 tab；二期新增 **Comment/Like/Report 三表 + 四版块论坛 + 评论/点赞/举报 + 审核台第三 tab「评论与举报」+ 敏感词/文件头校验/前端图片压缩 + 改密与超管重置临时口令**。端到端 41/41。与模块3 互补：模块3 结构化知识入库，模块7 体验分享不进地图。
一期=React+静态JSON+API；二期=后端(Node+Express+Prisma+SQLite+JWT)+MySQL/向量库（待接）；浏览页经 `src/api/catalog.js` API 优先 + 静态 JSON 回退。

## 技术栈
前端：React19 + Vite8 + react-router7 + framer-motion + lucide-react + leaflet。纯手写 CSS。脚本 dev/build/preview/lint(oxlint)。
后端（二期，独立 npm 项目 server/）：Node + Express + Prisma6(ORM) + SQLite + JWT(jsonwebtoken/bcryptjs/cors)，端口 8787。切腾讯云只需改 schema provider(sqlite→mysql) + .env DATABASE_URL；嵌套数组用 String 存 JSON 文本，无需改结构。前端经 src/api/client.js（BASE=VITE_API_BASE||localhost:8787，token 键 jz-token）对接；浏览页仍读本地 JSON，仅写/鉴权/看板走 API。

## 关键约定
- 数据全放 src/data/*.json，每条必须带 source 出处链接。
- 每条必须有图：item.images[0]/f.image 无空值容错，留空破图；无实拍用水墨插画+imageNote，绝不可称插画为史料照片。
- 人物配图：一人一图，古代优先传世画像/拓本/塑像；能找到真实影像则换真实图并标"实拍/历史照片"；仅无存世影像才保留水墨示意图并注明。换图只改 figures.json 的 image 指向，绝不动旧图文件。
- 坐标 lat/lng 取自高德，新补马边等条目为估算待复核。
- 字段取值：relics.level（全国重点/省级/市级/A级景区）、heritage.level（国家级/省级/市级）。
- 页面级 CSS 同名同目录。
- 品牌标识：导航栏左上角原为**朱红印章内「乐山」双字**（原创 SVG，2026-11-02 前）。**2026-11-02 用户要求换成桌面 jiazhou/dd795c9f018e815a5d307ba517a5b6a1.jpg（白底圆形徽标+乐山+嘉州文脉，1354×1279）**→ 已复制到 public/images/brand-logo.jpg，Layout.jsx 用 `<img class="brand-logo">` 引用，旁不再重复 嘉州文脉 文字。悬浮 AI 球（AIWidget）仍是独立印章球，未动。乐山市官方城市 LOGO（2025「我心向往 乐山乐山」）配套《城市形象标识应用规范》，**不可擅用**。审美类改动先给候选再实施，别盲改。

## 数据规模（2026-11-06 实测更正）
11 区县 / relics32 / heritage34 / figures30 / customs17 / timeline63 / scenic27 / foods24 / routes11 = **238 条** + quiz51。七类覆盖 11 区县无空块。**研学路线 11/11 全覆盖**（五通桥/井研/峨边三缺口线已补）；薄弱区县（五通桥/峨眉山/沐川）已增厚。全量复核：139 图片引用 0 缺失、105 source 链接 curl 全 200。⚠️ 旧的「237 条 / 8 条路线 8 区县」是 11-02 旧口径，已作废；以 `docs/阶段进度对照表-2026-11-06.md` 为准。
权威源：乐山市文化馆 lsswhg.org.cn、市中区新闻网 szq.leshan.cn、峨眉山佛教网 emsfj.com、各区县门户。⚠️ 四川省情网 scdfz.org.cn 已失效，旧链接统一换 scsqw.cn（curl 验 200）。

## 目录速查（详见各文件）
App.jsx 13 路由。utils/knowledge.js（RAG检索层，8类，search/searchAll/findDoc/docBody）、utils/llm.js（DeepSeek 真连，key 优先级 localStorage→.env.local VITE_DEEPSEEK_API_KEY，无则降级）、utils/agents.js（4角色人格+buildSystemPrompt）。
components：AIWidget（悬浮印章球，/ai 页隐藏）、Layout（滑动标签条导航，无汉堡）、CircularCarousel（3D轮播，10张本站实景兜底）、StudyPoster（Canvas 海报+二维码）。
pages：Home/Fengwu/Travel/Map/Study/Search/Library/Figures/Contribute/Timeline/AI/County/Detail。
server/（二期后端，独立 npm 项目）：prisma/schema.prisma(模型:County/Relic/Heritage/Figure/Custom/Scenic/Food/Timeline/Route/Quiz + User + Submission)、prisma/seed.js(从 src/data 迁移251+条，幂等)、.env(DATABASE_URL/JWT_SECRET/PORT=8787，gitignore 排除)、src/index.js(REST API)、src/middleware/auth.js(signToken+authMiddleware)。启动 cwd=server：`npm start` / `npm run dev`；迁移 `npx prisma migrate dev`；重灌 `npm run db:seed`。

## ⚠️ 操作禁忌
- 禁止直接 `vite build` 清空 dist，重建须换输出目录或先备份。
- **沙箱 safe-delete 守卫会拦截 vite 构建清空已有输出目录（>50 文件）**：报 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`，构建在 `prepareOutDir` 阶段 abort，产物残缺（只剩 images+index.html，**无 assets / JS/CSS 没打包**），表现为"空输出"。**解法：构建到「不存在的新目录」（emptyDir 面对 0 文件不触发守卫）→ 完整产物，再 `cp -r 新目录/. dist/`（覆盖式、不删除、不触发守卫）**。本次用 `dist-latest` 构建成功、已同步 dist 并 preview 验证 200。
- **删除类操作被守卫拦且用户已三次拒绝**（rm -rf dist、vite 清空 dist-final、2026-11-02 rm -rf dist-20261031-legacy）。⚠️ 聊天里口头授权 ≠ 沙箱弹窗放行：2026-11-02 用户文字说「授权清理」，但沙箱交互式弹窗仍被点拒，命令未执行。凡需在项目内删文件/目录，应让用户自己在资源管理器手动删（走回收站），不要由我执行删除命令；否则改用"构建到新目录+cp 覆盖"等不删除方案。
- 移动端导航不可用汉堡，必须横向滑动标签条。
- 清理 public/images 前必须先 grep 引用（曾误删 train_cut.png）。
- 给 flex item 设 height 前先查它的 flex-basis：列向（column）容器里 `flex:1` 的 basis 为 0，会压过 height 让高度塌成 0（2026-11-01 文化地图页手机端因此整个地图不可见，修法是在响应式里加 `flex:none`）。布局改动（order/height/flex）必须验证实际渲染，不能只凭 CSS 推断。
- **进场门 `EntranceGate` 是固定深色水墨场景，不跟随站点明暗主题**：登录卡内表单/标签/边框/占位符/自动填充一律用固定亮色，绝不能套 `--text` / `--text-dim` / `--border` 等主题变量——浅色主题下它们变深墨色，会「深字压深底」让账号密码看不清（2026-11-05 用户反馈，已修）。`.eg-mode` 按钮早就强制亮色，表单是历史漏网处；同类固定深色覆盖层都要遵守。

## 移动端偏好
盲改易过犹不及；用户没点名具体别扭页面时只做共性补强（overflow-x:hidden 兜底、内边距收紧），被点名再做精修。
- 2026-11-01 用户点名「文化地图手机端不适配」→ 已精修 /map（16d5d82）：手机端地图置顶（CSS order 换位，不动 DOM）、区县列表改横向 chips 取消嵌套滚动、筛选横滑单行、弹窗自适应窄屏、窄屏初始 zoom 8、点区县自动滚回顶部；中屏 761–1024px 导航两行时 .map-page 高度补偿为 calc(100vh - 104px)。通用经验：手机端调区块顺序优先用 CSS order；忌"页面滚动套内部滚动区"；地图页必须置顶且点选后要滚回视野。手机端点位详情已改为**自绘底部卡片 .map-sheet**（不再是 leaflet 弹窗）：narrow/active state + Marker `eventHandlers.click` 触发 + Popup 条件渲染 `{!narrow && …}`（宽屏零回归），Popup 统一 autoPan={false}。⚠️ 切勿再用 CSS 覆盖 .leaflet-popup 的定位/transform 去做定制——popup pane 是 shrink-to-fit 容器，`left+right+width:auto` 会循环依赖导致宽度塌成 0、表现为"点不开"；第三方组件的定制要自绘组件，别劫持其内部 DOM 与内联样式。

## 当前 git 状态
最新存档以 `git log --oneline -1` 为准（2026-11-05 起不再在此处逐个记 hash，避免记录本身永远落后于提交）。近期主线：研学圈第一期 MVP → 超管改手机号 → 移除演示账号 → 登录表单对比度修复 → 编辑后入库/检索纳入 → 审核真入库 → 白屏修复+一体启动。dist 类、dev.db、server/uploads、临时诊断脚本与图片处理遗留均由 .gitignore 排除。用户不熟悉命令行，靠存档点回滚，每次介入先查 git 状态。

## 协作方式
用户豆包↔我交替开发，读写同一份磁盘文件。交接须给当前文件原文而非"接着改"。解释技术用生活比喻（照相簿/存档点），明确操作是否可逆、文件是否移动。

## 研学路线约束（2026-10-31 实测）
站点只能用 relics / heritage / scenic 三类——customs 与 foods 全部条目无 lat/lng（foods/figures 本就无单一坐标，由 MapPage 按区县治所散开），站点引用它们会缺坐标。站点坐标直接沿用源条目真实值，禁止手抄。峨眉山仅 3 个可用站点（relics emei-mountain 与 scenic emeishan 属同实体同坐标，不可同线使用）。

## 当前待办（2026-11-06 更新）
- 📋 完整「已做 / 未做」对照表见 `docs/阶段进度对照表-2026-11-06.md`（P1 交付后更新）。**P1 四项 2026-11-06 已全部做完**（研学圈二期 / UGC 治理 / 账号自助 / 导出深化，41/41 通过）。剩余未做 9 项：P0 三项（公网部署含 VITE_API_BASE 同源化、微信 OAuth、模块6 3D 展厅）+ P2 六项（坐标复核、历史图片瘦身、堆积清理、key 清理、运维与竞赛材料）。
- ⚠️ **上线前必修两处（2026-11-06 逐接口核对发现，尚未修改代码）**：① `server/src/index.js` 的 `GET /api/submissions` 未挂 `authMiddleware`，`expandSubmission()` 会返回 `contact`（投稿人联系方式）、`reviewNote`、`draft`，游客可直接拉全库 → 公网部署即个人信息泄露。修法：加 admin 鉴权 + 另开脱敏的 `/api/submissions/mine?ids=...` 供投稿人查状态。② `ContributePage` 的「我的提交 / 审核意见 / 已入库」**只读 localStorage**，提交时写入 pending 后从不同步后端，故投稿人在另一台设备上看不到审核结果、驳回理由与已入库状态；旧笔记「审核意见提交者可见」对**文化线索不成立**（研学动态走 `/api/moments/mine` 是通的）。详见 `docs/流程表-2026-11-06.md` 第 13 节。
- ✅ 研学圈第一期 MVP 已完成（a68970f，端到端 28 项全过）；**第二期**：评论 / 点赞 / 论坛分版（用户明确放到后面做）
- ✅ 内容厚度 + 全量复核 + 构建同步 dist：已完成（提交 3b16c46）
- ✅ 物理清理已完成（2026-11-02）：删除 24 个 dist-* 堆积目录（约 1.4G），项目 ~1.8G → 411M。
- ✅ 阶段A + 阶段B + 账号管理/自注册：均已 git 提交（a264003 阶段A → 82ecf1b 阶段B → 4772158 账号管理+自注册），端到端冒烟全绿。
- 马边等新补条目 lat/lng 为估算值，待高德实点复核
- ✅ 社区共建审核台（模块3）二期闭环已完成：投稿落库 + 审核 PATCH(admin) + 真 RBAC，审核意见提交者可见
- ✅ DeepSeek key 已轮换：旧暴露 key（sk-23a9…bf36）退役，新 key 写入 .env.local（curl 验 HTTP 200 连通）。⚠️ 浏览器端若曾在「模型设置」存过旧 key，localStorage 优先级高于 .env.local，需到 /ai 模型设置页清空或改为新 key 才生效
- 部署公网（目前仅本地构建+本地后端，未上线）：上线需把后端部署到腾讯云（切换 MySQL 连接串）+ 前端 VITE_API_BASE 指向公网 API
- dist 内堆积多份孤儿 chunk（多次构建累积），无害、gitignore 排除；如需清理让用户手动删
- prisma/prisma/dev.db 旧空库残留，待用户确认再删

## 安全提醒
⚠️ 旧 DeepSeek key（sk-23a9…bf36）曾明文暴露，已于 2026-11-02 轮换退役，新 key 存于 .env.local（gitignore 排除，不入库不硬编码）。若 DeepSeek 平台侧也吊销了旧 key，轮换即完成。浏览器端 key 读取优先级：localStorage('llm_api_key') → .env.local(VITE_DEEPSEEK_API_KEY)。
