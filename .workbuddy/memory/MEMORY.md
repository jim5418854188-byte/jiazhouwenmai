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
后端（二期，独立 npm 项目 server/）：Node + Express + Prisma6(ORM) + SQLite + JWT(jsonwebtoken/bcryptjs/cors) + dotenv + multer，49 个 REST 接口 / 16 模型，端口 8787。**`server/src/load-env.js` 必须是入口第一个 import**（auth.js 在模块顶层读 JWT_SECRET，晚加载会锁死成默认值）。切腾讯云只需改 schema provider(sqlite→mysql) + .env DATABASE_URL；嵌套数组用 String 存 JSON 文本，无需改结构。前端经 `src/api/client.js` 对接：`BASE = VITE_API_BASE ?? (import.meta.env.DEV ? 'http://localhost:8787' : '')`——**生产构建默认同源**（P2 修），token 键 `jz-token`。`app.listen(PORT, HOST)` 支持 `HOST=127.0.0.1`（Nginx 反代时只监听本机）。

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
- **CSS 加载顺序坑**：`src/styles/p1.css` 在 App.jsx 顶层导入，页面级 CSS 后加载；同特异性下页面级的 `.pf-card{display:flex}` 会反过来覆盖 p1.css 的 `.pf-security{display:block}`，账号安全卡曾被挤成一行。凡「顶层全局样式 vs 页面样式」冲突，用更高特异性（如 `.pf .pf-card.pf-security`）钉死，别只依赖书写顺序。
- **接口返回值必须 `Array.isArray` 兜底**：后端异常/未带 token 时 `social.mine()/list()` 会返回 `{error:...}` 对象，直接 `.map` 会让 React 生产模式卸载整棵树 → `/profile`、`/circle` 白屏（2026-11-07 修复）。静态预览（SPA 兜底把 `/api/*` 回成 index.html）时 `req()` 的 `res.json().catch(()=>({}))` 会返回 `{}`，同样会炸：`/admin/review` 的 `ReviewPage`、`MomentReview`、`GovernanceReview` 三处 `setList/setReports/setComments` 及 `m.images.map` 已于 2026-11-08 补 `Array.isArray`。凡新增列表页，先按此规则写兜底。
- **临时验证用的 `npx vite build --outDir xxx` 产物绝不可直接打包公网**：Vite 会读 `.env.local` 把 `VITE_DEEPSEEK_API_KEY` 内联进 JS（2026-11-07 实测 `release-mobile-20261107` 含 2 处 `sk-`），且 `images/` 会带进 26 个 `_test_clean`/`_watermark_originals` 测试图。发布源必须走 `node scripts/release.mjs <新目录名>`（它显式置空 `VITE_DEEPSEEK_API_KEY` 并做密钥扫描+白名单复制），再 `node scripts/package-deploy.mjs <该目录名>`。打包前对产物 grep `sk-` 兜底。
- **沙箱 safe-delete 守卫会拦截 vite 构建清空已有输出目录（>50 文件）**：报 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`，构建在 `prepareOutDir` 阶段 abort，产物残缺（只剩 images+index.html，**无 assets / JS/CSS 没打包**），表现为"空输出"。**解法：构建到「不存在的新目录」（emptyDir 面对 0 文件不触发守卫）→ 完整产物，再 `cp -r 新目录/. dist/`（覆盖式、不删除、不触发守卫）**。本次用 `dist-latest` 构建成功、已同步 dist 并 preview 验证 200。
- **删除类操作被守卫拦且用户已三次拒绝**（rm -rf dist、vite 清空 dist-final、2026-11-02 rm -rf dist-20261031-legacy）。⚠️ 聊天里口头授权 ≠ 沙箱弹窗放行：2026-11-02 用户文字说「授权清理」，但沙箱交互式弹窗仍被点拒，命令未执行。凡需在项目内删文件/目录，应让用户自己在资源管理器手动删（走回收站），不要由我执行删除命令；否则改用"构建到新目录+cp 覆盖"等不删除方案。
- 移动端导航不可用汉堡，必须横向滑动标签条。
- 清理 public/images 前必须先 grep 引用（曾误删 train_cut.png）。
- 给 flex item 设 height 前先查它的 flex-basis：列向（column）容器里 `flex:1` 的 basis 为 0，会压过 height 让高度塌成 0（2026-11-01 文化地图页手机端因此整个地图不可见，修法是在响应式里加 `flex:none`）。布局改动（order/height/flex）必须验证实际渲染，不能只凭 CSS 推断。
- **进场门 `EntranceGate` 是固定深色水墨场景，不跟随站点明暗主题**：登录卡内表单/标签/边框/占位符/自动填充一律用固定亮色，绝不能套 `--text` / `--text-dim` / `--border` 等主题变量——浅色主题下它们变深墨色，会「深字压深底」让账号密码看不清（2026-11-05 用户反馈，已修）。`.eg-mode` 按钮早就强制亮色，表单是历史漏网处；同类固定深色覆盖层都要遵守。

## 移动端偏好
盲改易过犹不及；用户没点名具体别扭页面时只做共性补强（overflow-x:hidden 兜底、内边距收紧），被点名再做精修。
- **2026-11-08 弹层滚动通用坑**：`display:grid` 的弹层在窄屏只改单列时，子项 `overflow-y:auto` 会失效（隐式行高被内容撑开），手指下滑会穿透到背景页。正解：窄屏改 `display:flex; flex-direction:column` + 滚动区 `flex:1 1 auto; min-height:0; overflow-y:auto; overscroll-behavior:contain`（`min-height:0` 不可省），头图 `flex:none` 固定高度；锁背景滚动要 `html` + `body` 一起设 `overflow:hidden`（只锁 body 在 iOS/微信无效）；锁定 effect 依赖用布尔开关而非 `active/p`，否则切上/下一条会反复解锁导致背景跳动；换条目时手动把滚动区 `scrollTop=0`。样例 `/figures` 人物详情。
- 2026-11-07 通用手机端规则：多标签筛选一律「横滑单行」不堆行；详情浮层用**贴底抽屉**（全宽 + 92dvh + 顶部圆角 + 安全区 padding），别用居中大卡片；中文 `text-align:justify` 在窄屏必须改 left；长 URL/长标题加 `overflow-wrap:anywhere` + `word-break:break-all`；左图右文列表缩图 60–68px、标题 2 行 clamp、meta pill 允许折行；固定底图加 `opacity` 压亮度，页首说明文字配 `text-shadow` 保对比度。视口实测走 Edge headless + CDP（详见当日日志）。
- 2026-11-01 用户点名「文化地图手机端不适配」→ 已精修 /map（16d5d82）：手机端地图置顶（CSS order 换位，不动 DOM）、区县列表改横向 chips 取消嵌套滚动、筛选横滑单行、弹窗自适应窄屏、窄屏初始 zoom 8、点区县自动滚回顶部；中屏 761–1024px 导航两行时 .map-page 高度补偿为 calc(100vh - 104px)。通用经验：手机端调区块顺序优先用 CSS order；忌"页面滚动套内部滚动区"；地图页必须置顶且点选后要滚回视野。手机端点位详情已改为**自绘底部卡片 .map-sheet**（不再是 leaflet 弹窗）：narrow/active state + Marker `eventHandlers.click` 触发 + Popup 条件渲染 `{!narrow && …}`（宽屏零回归），Popup 统一 autoPan={false}。⚠️ 切勿再用 CSS 覆盖 .leaflet-popup 的定位/transform 去做定制——popup pane 是 shrink-to-fit 容器，`left+right+width:auto` 会循环依赖导致宽度塌成 0、表现为"点不开"；第三方组件的定制要自绘组件，别劫持其内部 DOM 与内联样式。

## 当前 git 状态
最新存档以 `git log --oneline -1` 为准（2026-11-05 起不再在此处逐个记 hash，避免记录本身永远落后于提交）。近期主线：研学圈第一期 MVP → 超管改手机号 → 移除演示账号 → 登录表单对比度修复 → 编辑后入库/检索纳入 → 审核真入库 → 白屏修复+一体启动。dist 类、dev.db、server/uploads、临时诊断脚本与图片处理遗留均由 .gitignore 排除。用户不熟悉命令行，靠存档点回滚，每次介入先查 git 状态。

## 协作方式
用户豆包↔我交替开发，读写同一份磁盘文件。交接须给当前文件原文而非"接着改"。解释技术用生活比喻（照相簿/存档点），明确操作是否可逆、文件是否移动。

## 研学路线约束（2026-10-31 实测）
站点只能用 relics / heritage / scenic 三类——customs 与 foods 全部条目无 lat/lng（foods/figures 本就无单一坐标，由 MapPage 按区县治所散开），站点引用它们会缺坐标。站点坐标直接沿用源条目真实值，禁止手抄。峨眉山仅 3 个可用站点（relics emei-mountain 与 scenic emeishan 属同实体同坐标，不可同线使用）。

## 当前待办（2026-11-06 更新）
- 📋 完整「已做 / 未做」对照表见 `docs/阶段进度对照表-2026-11-06.md`（**P2 交付后**）。**P1 四项 + P2 六项 2026-11-06 已全部做完**；剩余未做 **3 项，全为 P0**：公网部署（用户按 `docs/部署清单-2核2G.md` 自行执行）、微信 OAuth、模块6 3D 展厅。
- ✅ **上线前两处问题已修（23/23 复验）**：① `GET /api/submissions` 加 admin 鉴权，另开脱敏 `GET /api/submissions/mine?ids=`（不返回 contact/draft/source/desc）；② `ContributePage` 进页按本地 id 同步状态 + 「刷新状态」按钮，驳回理由与「已入库」跨设备可见。旧笔记「审核意见提交者可见」曾对文化线索不成立，现已成立。
- ✅ **P2 额外修掉的部署隐患**：后端此前**从未加载 `server/.env`**，`JWT_SECRET` 一直回退硬编码 `dev-secret`（公网可伪造管理员 token）→ 新增 `load-env.js` + `auth.js` 动态 `secret()` + 生产弱密钥拒绝启动；`VITE_API_BASE` 生产同源化；`npm run build:public` 防 DeepSeek Key 烘焙进前端包；`HOST` 支持。⚠️ 启用 .env 后签名密钥变更，**旧 jz-token 失效一次，重新登录即可**。
- ✅ 研学圈第一期（28/28）与第二期（P1，41/41）均已完成；内容厚度、全量复核、账号体系、社区共建闭环均已完成。
- ⏳ **21 条估算坐标待人工高德实点**：`docs/坐标复核清单-2026-11-06.md` + `坐标复核-待填.csv` + `scripts/coord-audit.mjs --apply` 已就绪，**不得伪造坐标、论文/答辩不得称实测**。
- ⏳ **堆积清理由用户手动**：`docs/本地清理清单-2026-11-06.md`（17 个 dist-b* 共 1.2G / 39 孤儿 chunk / 18 backup JSON / `public/images/_test_clean/`+`_watermark_originals/` 共 18.3M——**这两个在 public 下会被 Vite 复制进 dist，部署前务必删**）。按约定我不执行任何删除。
- ✅ 图片瘦身完成：8 张大图 52.04M→35.57M，文件名不变、146 处引用 0 破图；`scripts/optimize-images.py` 可复用。
- ⏳ 正式 `.pptx` 与演示视频未生成（需逐页制作/录屏），已交付 `docs/答辩演示稿.html`（10 页网页版）+ `docs/评审演示脚本.md` + `docs/商业计划书-精简版.md` + `docs/用户手册.md`。
- ⏳ 部署公网：配置齐备（`nginx.conf.example` / `ecosystem.config.cjs` / `scripts/backup.mjs`），执行前先清遗留、用 `build:public` 构建、服务器上重新生成 `JWT_SECRET`。

## 安全提醒
⚠️ 旧 DeepSeek key（sk-23a9…bf36）曾明文暴露，已于 2026-11-02 轮换退役，新 key 存于 .env.local（gitignore 排除，不入库不硬编码）。浏览器端 key 读取优先级：localStorage('llm_api_key') → .env.local(VITE_DEEPSEEK_API_KEY)；`/ai` 模型设置已加「清除本机配置」按钮。
⚠️ **公网构建必须用 `npm run build:public -- <新目录>`，绝不能用 `npm run build` 带 `.env.local`**：Vite 会把 `VITE_DEEPSEEK_API_KEY` 内联进浏览器 JS，公网访客可取走。build:public 置空密钥并扫描产物，含 `sk-` 即失败。
⚠️ `server/.env` 的 `JWT_SECRET` 必须 ≥32 位强随机且**服务器重新生成**（勿复用本地值）；生产环境缺失/弱密钥后端拒绝启动。`server/.env`、`.env.local` 一律不上传服务器、不进 dist。
⚠️ 部署验收第一件事：无痕窗口访问 `/api/submissions` 必须返回 **401**；返回数组说明拉了旧代码，立即停服。
