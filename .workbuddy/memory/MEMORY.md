# 项目长期笔记：jiazhou-wenmai（嘉州文脉）

## 身份与边界
乐山乡土文化智能数字地图平台。赛道：互联网+（红旅/文创/乡村振兴）、挑战杯、三创赛、国创赛。铁律：只做乐山市 11 区县。核心＝交互式地图 + 多角色 RAG 文化智能体 + 乡土研学。

## 模块进度
- 0 基座 ✅（含 /library 分类资源库）
- 1 研学教育 ✅ 11 条路线覆盖 11/11 区县，任务卡/测验/笔记/闯关/二维码/研学手册
- 2 AI 智能体 ✅ 问答官 + 史料勘误助手，DeepSeek 走服务端代理（访客免填 key），域外拒答
- 3 社区共建 ✅ /contribute → /admin/review，通过写 `cm-${id}` 真入库；`/api/submissions` 仅 admin，另开脱敏 `/mine?ids=`
- 4 多端导出 ✅ H5/海报/二维码/打印 + 服务端研学手册/离线包/分享卡 SVG（真 PDF 需嵌中文字体，暂用自包含 HTML+打印）
- 5 管理后台 ✅ AdminGate 真登录（JWT + `role==='admin'`），审核三 tab，超管＝手机号 13540920378
- 6 3D 非遗展厅 ⬜ 未做
- 7 研学圈/个人中心 ✅ /profile + /circle，9 图上限、审核后公开、评论/点赞/举报、改密与超管重置
- 8 智能行程「我的嘉州活化方案」✅ `/plan`：大自由输入框为主（用户明确反对局限式选择栏），67 个带出处点位，规则引擎生成 + AI 只润色措辞；意图族配额防「全排成吃的」
- 9 嘉州好店 ✅ `/shops` 合并「商家入驻 + 非遗文创构想」，36 家编辑部收录 + 共建商家，仅 `contactPublic===true` 展示联系方式
- 10 数据与推荐（一期，2026-12-03 本地完成未部署）✅：营业时间/闭馆日 `spot-hours.json` + 花季 `spot-season.json`（`scripts/gen-spot-meta.mjs` 生成，`src/utils/hours.js` 消费）；首页每日三选 `src/utils/dailyPicks.js`（种子=日期、确定性、自检+明日预告，`DailyRecommend` 组件）；路线点评 RouteReview 表 + `/api/routes/:id/reviews`（贝叶斯平均排名、一人一条可改删、JWT 用 **req.user.uid**）；`/plan` 出行日期选择 → 闭馆日跳过/非花季避让。**改 planEngine 必跑 `node scripts/check-plan.mjs`**（10 用例 15 断言）。三期（2026-12-04 本地完成未部署，v44）✅「智能体每周找新数据」：新表 Discovery + `server/src/jobs/discover.mjs` 每周一 07:00 抓乐山新闻网首页最新文章 → DeepSeek 抽取店名/地址 → **硬校验逐字匹配原文防编造** → pending → `/admin/discoveries` 审核 → `dailyBoard(date,{discovered})` 注入推荐池（每天保底 1 条新收录，卡片外链原文、配图仍品类示意）。`/api/daily-board` 有 freshCount 缓存失效逻辑，审核后当天立即生效。实测抓到 25 家真实店（2026-12-03 报道），通过 6 家。**只做官方媒体源，绝不抓抖音/小红书原帖**。
二期（2026-12-03 本地完成未部署，提交 96de5db）✅：服务端每日管线 server/src/jobs/daily.mjs——每天 06:30 抓官方白名单源（emsfj.com/leshan.gov.cn，只存标题+链接+来源，平台内容不抓）入 DailyNews + 同源算法生成 DailyPickRecord；算法双端同源靠 esbuild bundle（scripts/sync-server-daily.mjs，gen-spot-meta 末尾自动同步）；接口 /api/daily-picks（今天优先缺则现场算、判日期用本地时区勿用 toISOString）与 /api/daily-news、/api/admin/daily/status|refresh；前端 DailyRecommend 云优先本地兜底 + DailyNews 动态条。12-04 用户澄清真实诉求（要一批具体小店+打卡点清单而非公告），首页已改 `DailyBoard`「今日乐山清单」：每天 3 打卡（scenic 真图）+4 小店（店名/人均/示意标注），替换 DailyRecommend+DailyNews；`src/utils/dailyBoard.js` + `scripts/check-board.mjs`（14天×6断言），DailyPickRecord 加 board 字段、`/api/daily-board`，打包脚本已聚合两个算法。方案文档 docs/大工程-数据与推荐系统改版方案-2026-12-03.md
- 一期 React+静态 JSON；二期 Node+Express+Prisma6+SQLite+JWT（49 接口/16 模型），浏览页 `src/api/catalog.js` API 优先 + 静态 JSON 回退
- 前端 v8（提交 0eaf3ea）按比赛预览版 desktop.html 推翻重做 19 个路由页；视觉基础层 `src/styles/preview-ui.css`（`pv-*`，作用域 `.pv`，零硬编码色值）

## 技术栈
前端 React19 + Vite8 + react-router7 + framer-motion + lucide-react + leaflet，纯手写 CSS；`dev:all` 一键同启（5173 常被占 → 落到 5174）。
后端独立 `server/`：Express + Prisma + SQLite + JWT，本地 8787、公网 8080。**`server/src/load-env.js` 必须是入口第一个 import**（auth.js 模块顶层读 JWT_SECRET）。切 MySQL 只改 provider + DATABASE_URL。
`src/api/client.js`：`BASE = VITE_API_BASE ?? (DEV ? 'http://localhost:8787' : '')`；token 键 `jz-token`，会话 `jz-session`/`jz-admin-session`，进场门 `jz-entrance-done`。静态托管 `STATIC_DIR` 现读磁盘，换前端文件不需重启。

## 数据约定
- 全部 `src/data/*.json`，每条必须带 `source` 出处 + 配图；无实拍用水墨插画 + `imageNote`，绝不可称插画为史料照片。
- **配图铁律**：绝不用 AI 生成图（用户当场拒绝过），只要真实出处可见的照片；找不到就保留既有示意图，不编造。
- 坐标取高德；21 条估算坐标待人工实点（`docs/坐标复核清单-2026-11-06.md`），不得伪造、答辩不得称实测。
- 规模：11 区县 / relics32 / heritage34 / figures30 / customs17 / timeline63 / scenic27 / foods24 / routes11 = 238 条 + quiz51。
- 权威源：lsswhg.org.cn、szq.leshan.cn、emsfj.com、各区县门户；⚠️ scdfz.org.cn 失效，统一换 scsqw.cn。
- 人物：已并入资源库「历史人物」，`/figures` 只做重定向，统一 `/spot/figures/:id`；取景规则 `figure-image-guides.json` + `utils/figureImage.js`（有脸 13 条 cover+focus，塑像/碑刻 17 条 contain）。
- 历史大事：`/history/:key` 逐条详情（key＝djb2(`年份|事件`) 转 36 进制，生成脚本与 `utils/historyDetail.js` 必须同算法），无图就完全不渲染图片区。
- 活化方案：`plan-spots.json` 62 点位 + `plan-options.json` 8 组 96 标签；抖音/小红书原帖无稳定链接禁止直接入库，只用官方/媒体二手源；ugc 默认不进池，用时/花费一律标估算。
- 研学站点只能用 relics/heritage/scenic（customs/foods 无坐标）；坐标沿用源条目，禁止手抄。
- 品牌：`public/images/brand-logo.jpg` 白底圆徽，`<img class="brand-logo">`，旁不重复文字；官方城市 LOGO 不可擅用。审美改动先给候选再实施。

## 外观：明暗 × 四季（2026-12-03 定稿）
- 颜色唯一来源 `src/styles/seasons.css`：`:root[data-season]` 四套浅色（2026-12-03 按用户给的 60-30-10 色板定稿：春 主 #7BC47F／底 #FDFBF7／强调 #CDE8A8，夏 主 #2A9DF4／底 #F7FBFB／强调 #FFD166，秋 主 #C25E2E／辅助 #E8B04B／底 #FDF6EC，冬 主 #6B8CAE／底 #F8FAFC／强调酒红 #9E3B3B）＋ 文件末尾 `:root[data-mode="dark"]`「夜阑墨金」（底 #241c15 / 卡 #2e241b / 金 #d9a86a / 字 #f0e3ce）。**暗色与季节无关，季节只决定飘落物**。
- 骨架四季固定：正文 #1F2328、次要 #5C6672、边框 #E5E8EB、卡片白 #FFFFFF、阴影统一、圆角用 `--r-*`。设计稿主色是**色彩锚点**——小字直接用它对比度不足，`--primary`/`--btn-bg` 一律同色相压深一档（如春 #3F7C4A、夏 #1779BE、秋 #B55427、冬 #46688C），原始色只进 `--primary-soft`/`--glow-2`；`--cinnabar` 放该季强调色压深版，只做 10% 点缀。
- `<html>` 三个标记：`data-mode`（实际 light|dark）、`data-mode-pref`（偏好 light|dark|auto）、`data-season`（实际季节）；`data-theme` 仅同步 warm(春·秋)/cool(夏·冬) 兼容历史选择器与地图填色，**不要当用户开关**。
- 逻辑在 `src/utils/season.js`：`applyMode/applySeason` 写标记 + localStorage（`jz-mode`/`jz-season`，值可为 `auto`）+ 派发 `jz-mode-sync`/`jz-season-sync`；`startAppearanceClock()` 每分钟 + visibilitychange 核对钟点（6:30 明亮 / 18:30 暗色）与月份（3-5 春…12-2 冬），在 main.jsx 调用一次。
- `index.html` 首帧脚本同口径预算好三个标记防闪色，改逻辑必须同步改它。
- 开关 `src/components/AppearanceSwitch.jsx`（桌面胶囊＝模式图标+季节字，手机 34px 圆钮），一个面板两组：明暗三选一 + 季节「跟随时间/春夏秋冬」，选完不收起。旧 `SeasonSwitch`/`ThemeToggle`/`PetalFall` 已停用未删。
- `src/styles/modes.css` 只放暗色结构补丁（顶栏磨砂底、舆图 `--map-bg`、区县名、治理台状态胶囊、研学主题色提亮、发帖按钮、二维码留白）。新组件一律用变量，别往这里堆个案。
- p1.css / MomentComposer.css 的写死浅色已换成语义变量：`--surface-1/2/3`、`--line-soft/-gold`、`--ink-strong/body/dim/mute/faint`、`--seal/-fg`、`--ok/-soft/-line`、`--bg-inset`（浅色值＝原色，暗色在 seasons.css 覆盖）。
- 背景共用 `bg-haitang-landscape.jpg`，定位 `60% bottom`（桌面 body + 手机 body::before 两处一致）；`--bg-shade` 用当季背景色压图（冬用冰蓝白 rgba(240,246,252,...) 压掉海棠暖粉，做到"冷不脏"）；暗色靠横向墨色渐变 + `body::after` 固定暗角（暗角别塞进 `--bg-shade`，会打乱 background-size 顺序把底图缩成原尺寸）。
- 顶栏磨砂底走 `--nav-bg`（每季一个 rgba），别再写死 `rgba(246,239,221,.9)`。
- 地图：`MAP_COLORS` 五套 spring/summer/autumn/winter/night，`mapKey = mode==='dark' ? 'night' : season`，参与 GeoJSON key 重建，`zoomSnap={0.1}`；舆图底色 `--map-bg: var(--bg-card)`。

## ⚠️ 操作禁忌
- **活化方案 AI 红线**：`planAI.js` 只能改 title/subtitle/reason 措辞；点位、店名、时间、价格、出处由 `planEngine.js` 锁死。新增点位类型必须同步 `trip.js` 的 BOOKABLE 与 `spotDetail.js` 的 findSpot 分支。
- **发布构建必须 `node scripts/release.mjs <不存在的新目录>` → `package-deploy.mjs`**：它置空密钥、扫 `sk-`、白名单复制。绝不可 `npx vite build --outDir xxx`（会把 .env.local 烘进 JS）。
- **禁止直接 `vite build` 清空 dist**（safe-delete 守卫拦，产物残缺）：构建到新目录再 `cp -r 新目录/. dist/`。
- **删除类操作我不执行**（守卫拦 + 用户三次拒绝），让用户自己删。
- **接口返回值必须 `Array.isArray` 兜底**，否则生产模式整棵树卸载白屏。
- **CSS 顺序**：`preview-ui.css` 最后导入 → 同特异性永远压过页面 CSS，覆盖要写 `.页面前缀 .类名`；`seasons.css`/`modes.css` 必须排在最后两位。
- 大模型答案必须过 `src/components/RichText.jsx`，否则露 `**` 星号。
- 改页面 JSX 禁整块字符串替换（曾截断 export 报 `[MISSING_EXPORT]`），用 Edit 精确匹配。
- 进场门 `EntranceGate` 固定深色场景，不跟随明暗，内部一律固定亮色，不能套 `--text`/`--border`。
- 给 flex item 设 height 前查 flex-basis（column 里 `flex:1` 的 basis=0 会压过 height），布局改动必须看实际渲染。
- 第三方组件要自绘，别劫持内部 DOM（leaflet popup 曾塌成 0 宽）。
- 清 `public/images` 前先 grep 引用。

## 移动端规则
- 没点名具体页面时只做共性补强；实测走 Edge headless + CDP（375/320）。
- 顶栏不用汉堡横滑条：底栏固定 5 Tab，其余入口收进顶栏最右三横线菜单。**顶栏必须 `position: fixed`**（sticky 在 iOS16-/WKWebView 因 `overflow-x: clip` 回退 hidden 会随页面滚走），`.m-main` 补 `margin-top:56px`。
- 多标签筛选一律横滑单行；详情浮层用贴底抽屉；中文 justify 改 left；长串 `overflow-wrap:anywhere`。
- **弹层滚动坑**：grid 弹层窄屏改单列时子项 `overflow-y:auto` 失效 → 窄屏 `flex column` + 滚动区 `flex:1 1 auto; min-height:0; overscroll-behavior:contain`；锁背景 `html`+`body` 一起 `overflow:hidden`。
- /map：手机端地图置顶用 CSS order、区县 chips 横滑、窄屏 zoom 8；点位详情自绘 `.map-sheet`，Popup 条件渲染 + `autoPan={false}`。

## 部署与安全
- Windows Server 2025 / `C:\inetpub\wwwroot\jiazhou-wenmai`，全 PowerShell。`STATIC_DIR=.../release`、`PORT=8080`、`HOST=0.0.0.0`；计划任务 `JiazhouWenmai` + watchdog。SSH/SCP 端口 **2222**（`scp -O -P 2222`），安全组放行 8080。
- `.env`：`DATABASE_URL`、`JWT_SECRET`（≥32 位）、`SUPER_ADMIN_*`；`.env`/`.env.local` 不上传不进 dist。验收第一件事：无痕访问 `/api/submissions` 必须 401。
- 旧 DeepSeek key 已退役；新 key 存 `.env.local` 或 localStorage('llm_api_key')，无 key 降级本地检索。
- 部署包放 `桌面/嘉州文脉部署包/`。**当前线上＝2026-12-04 17:14 升级完成（源码存档点 562c08a，功能提交 4331c93）**：已含 v8 改版、明暗四季、每日清单、智能体每周发现、配图候选与详情页兜底。线上基线原为 0b8570a（11-23），本次跨越 45 次提交一次性升级。升级包 `桌面/嘉州文脉部署包/jz-push-20261204/`，操作单 `上线操作-照着做-20261204.md`，服务器端脚本 `scripts/upgrade-server-20261204.ps1`（备份 dev.db/.env → 整目录覆盖 src → prisma generate/db push → 导入 discovery → 恢复任务）。以后纯前端改动仍只需覆盖 release/；动后端再走完整升级。
- 纯前端改动只拷 `release/` 内容（Node 现读磁盘，不重启、不动 .env/数据库）；动 `server/src/index.js` 才需前端 scp → 后端 scp → `taskkill /F /IM node.exe` 让守护脚本重拉。SSH 未配免密，需用户本人输密码。

## 协作与待办
- 用户豆包↔我交替开发同一份磁盘文件；交接给原文而非「接着改」。解释技术用生活比喻，说明是否可逆。用户不熟命令行，靠 git 存档点回滚，介入前先 `git status`。
- 待办：公网验收与本次改版上线、微信 OAuth、模块6 3D 展厅、21 条坐标实点、正式 .pptx/演示视频、用户手动清理堆积的 release-v* 构建目录。
- 已交付文档：`docs/答辩演示稿.html`、`评审演示脚本.md`、`商业计划书-精简版.md`、`用户手册.md`、`部署清单-2核2G.md`。
