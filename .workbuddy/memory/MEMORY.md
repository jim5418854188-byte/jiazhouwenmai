# 项目长期笔记：jiazhou-wenmai（嘉州文脉）

## 身份与边界
嘉州文脉·乐山乡土文化智能数字地图平台。赛道：互联网+（红旅/文创/乡村振兴）、挑战杯、三创赛、国创赛。铁律：只做乐山市 11 区县。核心＝交互式地图 + 多角色 RAG 文化智能体 + 乡土研学。

## 模块进度
- 0 基座 ✅（含 /library 分类资源库）
- 1 研学教育 ✅（11 条路线覆盖 11/11 区县、任务卡/测验/笔记/闯关/二维码/研学手册）
- 2 AI 智能体 ✅（文脉问答官/史料勘误助手两角色 + 悬浮窗 + 详情页绑定；DeepSeek 走服务端代理，访客免填 key；2026-11-16 升级口语追问承接、本地美食/人气店 RAG、域外仍拒答；`src/data/food-guides.json` 8 条指南均带公开报道出处）
- 3 社区共建 ✅（/contribute 匿名提交 → /admin/review 审核 → pending→checking→passed/rejected；审核通过写 `cm-${id}` 真入库；`GET /api/submissions` 仅 admin，另开脱敏 `/mine?ids=`；提交者可见审核意见）
- 4 多端导出 ✅（H5/海报/二维码/打印PDF + 服务端研学手册HTML/离线包/分享卡片SVG。真·PDF 需嵌中文字体，暂用自包含 HTML + 打印）
- 5 管理后台 ✅（AdminGate 真登录 JWT+`role==='admin'`；`/api/admin/stats`；审核台三 tab；自注册 + 账号管理；超管＝手机号 `13540920378`，唯一 isSuper，口令仅存后端 bcrypt；演示账号已清除）
- 6 3D非遗展厅/文创联动 ⬜未做
- 7 研学圈/个人中心 ✅（/profile 头像昵称+我的动态、/circle 信息流、最多9图、审核后公开；Comment/Like/Report 三表 + 四版块论坛 + 评论/点赞/举报 + 敏感词/文件头校验/前端压缩 + 改密与超管重置临时口令。41/41 端到端。模块3 是结构化知识入库，模块7 是体验分享不进地图。**2026-11-23 增**：/profile 新增「我的行程」卡片与出发提醒（本机 `jz-trip` + `jz-trip-remind`，未登录也能看；提醒条可当天忽略），导航「我的」/手机印章在有行程时显示站数角标）
- 8 智能行程规划「我的嘉州活化方案」✅（2026-11-23 本地完成、未部署）：`/plan` 独立页，**第一步大自由输入框为主、8组96个宽标签默认收起可全跳过**（用户明确反对局限式选择栏）。一至三期：67 个带出处点位（含 5 条从 scenic.json 派生的经典景区，复用原 source/实拍、公示票价标估算、不新增坐标）+ 规则生成引擎 → AI 只润色措辞（候选集锁死）→ 审核通过共建商家入池。用户曾批「不智能」：说「想看景点和吃东西」全排成吃的；已用**意图族配额**修复（看景/吃/拍照/手作/买伴手礼分别识别、各留站位、零站位给提示），并加时长硬约束、「别爬坡/安静」硬排、写偏好时不说「没写需求」。改引擎必跑多意图回归用例。返回按钮必须保持与其他详情页一致的实心胶囊（`GoBack` 全局只抹平默认样式，页面自己要给 `.pl-back` 上色）；整单加入行程后 toast 与结果区都要引导到 /profile。
- 9 嘉州好店（真实店铺联系板块）✅（2026-11-23 本地完成、未部署）：`/shops` 把「商家入驻」与旧「非遗文创构想页」**合并为一个板块**（用户明确：不要独立构想页，要能看商家、联系商家、看产品）。36 家编辑部收录（官方/媒体出处的真实吃店）+ 审核通过的共建商家；招牌产品云/筛选/联系方式（仅 `contactPublic===true` 才展示，电话 `tel:`、网址、微信复制）/认领入口/入驻表单/我的申请进度。`/shop-join`、`/creative` 重定向到 `/shops`；导航与首页合并成单项（首页入口 10→9）。共建 `type: shop` **不写主资源库/地图**，通过后只进目录与方案候选池。
- 一期＝React+静态JSON；二期＝Node+Express+Prisma6+SQLite+JWT（49 接口/16 模型）。浏览页 `src/api/catalog.js` API 优先 + 静态 JSON 回退。
- **前端 v8（2026-12-02 提交 0eaf3ea）＝整体推翻重做**：19 个路由页逐页重写 JSX 结构 + 全量 CSS，按比赛预览版 `desktop.html` 的版式（返回实心胶囊 / pv-sec 标题 / 左图右档案 / 面板 / 胶囊筛选 / 卡片墙 / 玻璃统计条），**配色一个没改**（暖 #f6efdd/#b06a70、冷 #e9f1f2/#2f5f66）。视觉基础层是新增的 `src/styles/preview-ui.css`（`pv-*` 类名，作用域 `.pv`，main.jsx 最后导入，零硬编码色值）。旧 `portal-preview.css`/`portal-pages.css` 覆盖层保留但对重写页基本失配。

## 技术栈
前端 React19 + Vite8 + react-router7 + framer-motion + lucide-react + leaflet，纯手写 CSS，脚本 dev/build/preview/lint(oxlint)、`dev:all` 一键同启（5173 常被别的项目占用→落到 5174）。
后端独立 npm 项目 `server/`：Express + Prisma + SQLite + JWT(jsonwebtoken/bcryptjs/cors/dotenv/multer)，本地 8787，公网 8080。**`server/src/load-env.js` 必须是入口第一个 import**（auth.js 模块顶层读 JWT_SECRET）。切 MySQL 只需改 schema provider + .env DATABASE_URL；嵌套数组用 String 存 JSON 文本。
前端 `src/api/client.js`：`BASE = VITE_API_BASE ?? (import.meta.env.DEV ? 'http://localhost:8787' : '')`——生产同源；token 键 `jz-token`，会话 `jz-session`/`jz-admin-session`，进场门 `jz-entrance-done`。`app.listen(PORT, HOST)`。
静态托管 `STATIC_DIR`（默认 `../../dist`），Node 每次现读磁盘 → 换前端文件不需重启服务。

## 数据约定
- 数据全放 `src/data/*.json`，每条必须带 `source` 出处链接；每条必须有图，无实拍用水墨插画 + `imageNote`，绝不可称插画为史料照片。
- **配图铁律（2026-11-23 用户明确）**：绝不用 AI 生成图片（尝试生成水墨文创插画被用户当场拒绝），只要**真实出处可见的照片**。缺实拍时优先在站内找带权威出处的真实照片（如 figures.json 里传承人 `-photo` 实拍，可映射到对应非遗卡片并标注"传承人实拍"+出处），找不到就保留既有示意图，不编造、不 AI 生成。
- 人物一人一图，古代优先传世画像/拓本/塑像；换图只改 figures.json 的 image 指向，不动旧图文件。
- 坐标取自高德；21 条估算坐标待人工实点（`docs/坐标复核清单-2026-11-06.md`），**不得伪造、论文答辩不得称实测**。
- relics.level：全国重点/省级/市级/A级景区；heritage.level：国家级/省级/市级。
- 规模（2026-11-06）：11 区县 / relics32 / heritage34 / figures30 / customs17 / timeline63 / scenic27 / foods24 / routes11 = **238 条** + quiz51；139 图片引用 0 缺失、105 source 链接全 200。旧「237 条 / 8 路线」口径作废，以 `docs/阶段进度对照表-2026-11-06.md` 为准。
- 权威源：lsswhg.org.cn、szq.leshan.cn、emsfj.com、各区县门户。⚠️ scdfz.org.cn 已失效，统一换 scsqw.cn。
- **人物展示**（2026-11-23）：名人谱已并入资源库「历史人物」——导航/首页入口移除，`/figures` 只做重定向（`?p=id`→`/spot/figures/id`），FiguresPage.jsx 保留未启用。人物跳转统一 `/spot/figures/:id`。配图取景规则表 `src/data/figure-image-guides.json` + `src/utils/figureImage.js`：有脸的 13 条 cover+逐张 focus，塑像/碑刻/示意等 17 条 contain+角标；宽屏人物 header 统一 contain+模糊垫底，别再用 cover 裁脸。
- **历史大事**（2026-11-23）：资源库历史大事点「查看」进 `/history/:key` 逐条详情，**不再跳嘉州通史**；条目无配图就**完全不渲染图片区**，禁止补示意图。解读文本在 `src/data/timeline-details.json`（由 `scripts/gen-timeline-details.mjs` 生成），key＝djb2(`年份|事件`) 转 36 进制，`src/utils/historyDetail.js` 的 historyKey 必须同算法，改生成脚本要同步改工具。原 timeline.json 不动，页面须标"解读非史料原文"。
- **活化方案数据**（2026-11-23）：`plan-spots.json` 62 点位（official 39/media 16/ugc 7，由 `scripts/gen-plan-spots.mjs` 生成）、`plan-options.json` 8组96标签+10 prompt+31类 lexicon。**抖音/小红书原帖无稳定公开链接，禁止直接入库**；只用官方/媒体整理且正文标注「图源／小红书@」「图源／抖音」的二手源（乐山市文旅局逐店清单、市中区文旅双节攻略、四川经济网「非遗活化＋潮流表达＋沉浸体验」）。`ugc` 探店默认不进池，用户开「探店模式」才出现并标「待核实」。**点位无经纬度、用时/花费一律标估算非实测、非商业推荐无广告合作**。
- 研学站点只能用 relics/heritage/scenic（customs/foods 无 lat/lng）；坐标直接沿用源条目，禁止手抄；峨眉山仅 3 个可用站点。
- 品牌：导航栏左上角 `public/images/brand-logo.jpg`（白底圆徽 + 乐山 + 嘉州文脉），Layout.jsx 用 `<img class="brand-logo">`，旁不重复文字。乐山市官方城市 LOGO 有应用规范，不可擅用。审美改动先给候选再实施。
- **配色约定（2026-11-20 定稿）**：深色 `:root` = 宣纸暖赭（bg #2b241f / primary #d9a86a / cinnabar #e0644b / text #efe3d2），呼应乐山市花**海棠**；浅色 `:root[data-theme=light]` = 青白水墨系（原佛国青白配色变量仍在，只换了背景图）。`--glow-2` 深色暖红/浅色原青。改深浅共用背景层时用变量，别写死颜色。CSS 背景层第一层在最上——遮罩必须排在 `--bg-mountain` 之前，否则被山图盖住看不见。
- **背景图定稿（2026-11-20，覆盖此前"浅色永久不动"约定）**：两版共用 `public/images/bg-haitang-landscape.jpg`（用户提供的「海棠嘉州水墨山水」：乐山大佛+远山+粉色海棠枝，1920x1140/227KB）。`--bg-mountain` 深浅都指向它，背景定位 **`60% bottom`（桌面 body + 手机 body::before 两处一致）**——用户要"大佛和海棠都突出"，60% 让大佛居中、右上海棠枝同框；88%/100% 会把大佛挤出，72% 变化太弱，`100% auto` 整图铺开会留白且大佛被内容卡压住，都否决。`--bg-shade` 深色=径向暗角（`ellipse 88% 72% at 62% 30%` 覆盖大佛+海棠区域留亮、四周压暗保暖米白文字），浅色=淡青白提亮（左 0.3→右 0.1）；已**删除**旧 `--haitang-deco` SVG 暗纹（图里已有真海棠，避免重复）。旧的 `bg-photo-dark.jpg`/`bg-photo-light.jpg` 文件保留未删。背景提交 `aaa4fd9`→左移 `c37c2fd`→**大佛海棠同框定稿 `d53b8d4`**。
- **深色按钮配色（2026-11-20 定稿，提交 `561f02f`）**：用户嫌深色按钮"又粉又金难看"。新增按钮专用变量 `--btn-bg`(#8a5a38 赭褐)/`--btn-bg-hover`(#a26a44)/`--btn-bg-deep`(#6f4429 渐变深端)/`--btn-fg`(#f5ead6 宣纸米白)，**浅色 :root[data-theme=light] 全映射回原金底深字**（`--btn-bg:var(--primary)`/`--btn-fg:var(--bg-deep)`/`--btn-bg-deep:#b8934d`），浅色观感不变。深色 `--cinnabar` 由 #e0644b 珊瑚粉改 #b5563a 赭红、`--cinnabar-deep`→#9c4530（浅色 cinnabar 仍是 #b8342a 不动）。全站 41 个实心按钮（同块含 `background:var(--primary)`+深色字的规则）改用新变量；4 处 linear-gradient 按钮（AI悬浮球/搜索/研学进度条×2）也改。保留金色的例外：滚动条/选区/聊天气泡/打字点/时间轴圆点/标题装饰渐变。`seal-btn` 钤印字改 `--primary`、hover 用 `--cinnabar-deep`+`--btn-fg`。改按钮必须走这套变量，别直接改 `--primary`（标题立意）。批量脚本按规则块判断，排除 `::` 伪元素，勿误伤装饰。

## ⚠️ 操作禁忌
- **活化方案 AI 红线**：`src/utils/planAI.js` 的 AI 只能改 title/subtitle/每站 reason 的**措辞**；候选点位、店名、时间、价格、出处一律由 `planEngine.js` 从本地数据锁死，`applyAIWording` 只接受已在 stops 里的 id。无 key / 404 / 限流 / 格式错自动降级纯规则版，离线也要能演示。**新增可加入行程的点位类型时必须同步补 `trip.js` 的 BOOKABLE 白名单和 `spotDetail.js` 的 findSpot 分支**，否则点击静默失败或跳死链（`planSpot` 已补，含 `community-` 共建商家从本机 `jz-shops` 读详情）。
- **发布构建必须走 `node scripts/release.mjs <不存在的新目录>` → `node scripts/package-deploy.mjs <该目录> <输出zip>`**。它置空 `VITE_DEEPSEEK_API_KEY`、扫描 `sk-`、白名单复制、排除测试图。绝不可直接 `npx vite build --outDir xxx` 打包（会把 .env.local 密钥烘进 JS、带进 `_test_clean`/`_watermark_originals`）。打包前再 grep `sk-` 兜底。
- **禁止直接 `vite build` 清空 dist**；沙箱 safe-delete 守卫会拦「清空已有 >50 文件目录」报 `SAFE_DELETE_BULK_CONFIRM_REQUIRED`，产物残缺（只有 images+index.html）。解法：构建到不存在的新目录 → `cp -r 新目录/. dist/` 覆盖。
- **删除类操作我不执行**（守卫拦 + 用户曾三次拒绝）。聊天里口头授权 ≠ 沙箱弹窗放行。要删的项目内文件让用户自己在资源管理器删；堆积清理清单见 `docs/本地清理清单-2026-11-06.md`。
- **接口返回值必须 `Array.isArray` 兜底**：后端异常/未带 token/静态预览 SPA 兜底时 `req()` 返回 `{error}` 或 `{}`，直接 `.map` 会让生产模式卸载整棵树 → `/profile`、`/circle`、`/admin/review`、`/admin` 账号列表白屏。凡新增列表页先写兜底。
- **preview-ui.css 加载顺序铁律**：它在 main.jsx 最后一个导入 → **同特异性下永远压过页面级 CSS**。页面要覆盖它必须写 `.页面前缀 .类名`（例 `.pf .pf-mini`/`.detail .dt-hero-fig .dt-level`）。另 `portal-pages.css` 用 `:is(.dt-level, .his-kind, …)` 批量套皮肤，特异性同为 0,1,0 但加载更晚，会盖掉页面自己的徽章配色——被它点名的类要显式提权。
- **大模型答案要过 `src/components/RichText.jsx`**：DeepSeek 返回 Markdown，直接 `{m.text}` 会把 `**加粗**` 星号露出来。AIPage 气泡与 AIWidget 悬浮窗都必须用 `<RichText text={…} />`。
- **改页面 JSX 禁整块字符串替换**：曾用脚本整段替换 ShopDirectoryPage 的 return，把 `export default function` 头部一起截断，构建报 `[MISSING_EXPORT]`；大文件一律用 Edit 精确匹配，或先备份。
- **CSS 加载顺序坑**：`src/styles/p1.css` 在 App.jsx 顶层导入，页面级 CSS 后加载；同特异性下页面级 `.pf-card{display:flex}` 会覆盖 p1.css 的 `.pf-security{display:block}`。冲突时用更高特异性（`.pf .pf-card.pf-security`）钉死。
- **进场门 `EntranceGate` 固定深色水墨场景，不跟随明暗主题**：表单/标签/边框/占位符/自动填充一律固定亮色，绝不能套 `--text`/`--border`，浅色主题会「深字压深底」看不清。同类固定深色覆盖层同样处理。
- 清 `public/images` 前先 grep 引用（曾误删 train_cut.png）。
- 给 flex item 设 height 前查 flex-basis：column 容器里 `flex:1` 的 basis 为 0 会压过 height 塌成 0（/map 手机端地图不可见），响应式加 `flex:none`。布局改动必须验证实际渲染。
- 第三方组件定制要自绘，别劫持内部 DOM（leaflet popup 曾因覆盖定位导致宽度塌成 0「点不开」）。

## 移动端规则
- 盲改易过犹不及；没点名具体页面时只做共性补强，被点名再精修。视口实测走 Edge headless + CDP（375/320px）。
- 导航不用汉堡，横向滑动标签条；多标签筛选一律横滑单行；详情浮层用贴底抽屉（全宽 + 92dvh + 顶部圆角 + 安全区 padding）；中文 justify 改 left；长 URL/标题 `overflow-wrap:anywhere`；固定底图压亮度 + 页首文字 `text-shadow`。
- **弹层滚动坑**：`display:grid` 弹层窄屏改单列时子项 `overflow-y:auto` 会失效，手势穿透背景。正解：窄屏 `display:flex; flex-direction:column` + 滚动区 `flex:1 1 auto; min-height:0; overflow-y:auto; overscroll-behavior:contain`；锁背景滚动要 `html`+`body` 一起 `overflow:hidden`；effect 依赖用布尔开关；换条目手动 `scrollTop=0`。样例 `/figures`。
- /map：手机端地图置顶用 CSS order（不动 DOM）、区县 chips 横滑、窄屏 zoom 8、点选滚回顶部；点位详情自绘 `.map-sheet`，Popup 条件渲染 `{!narrow && …}` + `autoPan={false}`。

## 部署与安全
- Windows Server 2025 / `C:\inetpub\wwwroot\jiazhou-wenmai`，无 GUI，全 PowerShell。`STATIC_DIR=C:/inetpub/wwwroot/jiazhou-wenmai/release`，`PORT=8080`、`HOST=0.0.0.0`、`NODE_ENV=production`。计划任务 `JiazhouWenmai`（SYSTEM）+ watchdog。SSH/SCP 端口 **2222**（`scp -O -P 2222`），阿里云安全组放行 TCP 8080。
- `.env`：`DATABASE_URL="file:./dev.db"`、`JWT_SECRET`（≥32 位强随机，服务器重新生成）、`SUPER_ADMIN_USERNAME/PASSWORD`。`.env`、`.env.local` 一律不上传、不进 dist。验收第一件事：无痕访问 `/api/submissions` 必须 401。
- ⚠️ 旧 DeepSeek key（sk-23a9…bf36）已轮换退役；新 key 存 `.env.local` 或浏览器 localStorage('llm_api_key')，`/ai` 模型设置可清除本机配置。无 key 降级本地检索。
- 公网部署包放 `桌面/嘉州文脉部署包/`；旧 1514 / 20261108-1805 / 20261123-ui 包作废。**当前线上＝2026-11-23 22:50 版（源码 `0b8570a`）**，包 `桌面/嘉州文脉-公网部署包-20261123-ui2.zip`（41,792,472 B），资源名 `index-B0_st5pp.js` / `index--U1tlvBK.css`，发布存证 `docs/发布存证-2026-11-23.md`（内含「上线记录」段，产物汇总 SHA-256 `aee5bd4b5bf4e753…`）。本次**前后端同时上线**：`server/src/index.js` SHA-256 `37a3e79d57cb0d35…`，`/api/plan/shops` 线上已 200。SSH 端口 2222 **未配免密**，scp 需用户本人在 PowerShell 交互输密码。纯 UI 改动只需把 `release/` 内容拷过去（Node 每次现读磁盘，不重启、不动 .env/数据库）；但凡动 `server/src/index.js` 必须三步顺序：前端 scp → 后端 scp → `ssh ... "taskkill /F /IM node.exe"` 触发守护脚本重拉，否则新接口不生效。验收基线：首页 200 + 新资源名 + `/api/plan/shops` 200 + `/api/ai/status` 200 + 无 token `/api/submissions` 必须 401。

## 协作与待办
- 用户豆包↔我交替开发，读写同一份磁盘文件；交接给当前文件原文而非「接着改」。解释技术用生活比喻（照相簿/存档点），明确是否可逆、文件是否移动。用户不熟命令行，靠 git 存档点回滚，每次介入先查 `git status`。
- 最新存档以 `git log --oneline -1` 为准。P1 四项 + P2 六项已全做完；剩余：公网验收、微信 OAuth、模块6 3D 展厅、21 条坐标实点、正式 .pptx/演示视频、用户手动清理堆积。
- 已交付 `docs/答辩演示稿.html`（10页）、`docs/评审演示脚本.md`、`docs/商业计划书-精简版.md`、`docs/用户手册.md`、`docs/部署清单-2核2G.md`；三份软著材料在桌面相应目录（需用户本人改写说明书、手抄承诺、定权属、打 tag）。
