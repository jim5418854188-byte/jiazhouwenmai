# 项目长期笔记：jiazhou-wenmai（嘉州文脉）

## 竞赛身份（2026-10-29 定稿）
**全称：嘉州文脉・乐山乡土文化智能数字地图平台**
适配赛道：互联网+（红旅/文创/乡村振兴）、挑战杯大挑（哲社调查报告、科技发明B类）、小挑（商业计划·文旅数字化研学）、三创赛（文旅数字服务）、国创赛（创新训练）。
边界铁律：**只做乐山市全域 11 区县**，不扩张到全省/全国，靠在地深度对抗"大而空"质疑。
核心话语：聚焦乐山乡土文脉 + 交互式地图 + 多角色 RAG 文化智能体 + 乡土研学。

## 分模块目标（用户给的完整需求，验收以此为准）
- 模块0 基础基座：全域地图/区县档案/分类资源库/通史+县独立时间轴/全局检索/详情页 —— **✅ 已完成（2026-10-31 收口，100%）**：含新增 `/library` 分类资源库页（八类目×11区县统一浏览 + 逐条溯源跳转）
- 模块1 研学教育：研学路线polyline/任务卡/知识测验/研学笔记 —— **✅ 已完成 + 增强**：四件套（2026-10-30 建成）；2026-10-31 增补「综合闯关测验」（全 24 题洗牌/称号/薄弱路线建议/重新闯关）+「二维码分享」（qrcode 客户端生成，弹窗扫码 + 海报底部嵌码）
- 模块2 AI智能体：史官/传承人/文旅向导/史料勘误 四角色 + 悬浮窗 + 详情页上下文绑定 —— **✅ 已完成 + 已真连用户 DeepSeek**：llm.js 真连 DeepSeek（endpoint `api.deepseek.com/chat/completions`，默认模型 deepseek-chat，CORS 已验证通过，浏览器直连不被拦）；AIPage/AIWidget 读取 key 的优先级为 localStorage(`llm_api_key`) → `import.meta.env.VITE_DEEPSEEK_API_KEY`（`.env.local` 本地注入，.gitignore 已排除，**不硬编码进提交源码**），已 curl 实测该 key 有效、模型可返回精准回答；AIPage 顶部连接状态条（直连/本地一目了然）。⚠️ 该 key 曾于聊天中明文暴露，建议用户在 DeepSeek 平台轮换。
- 模块3 社区共建：线索提交 + 后台审核
- 模块4 多端导出：H5适配/PDF研学手册/海报/分享
- 模块5 管理后台（二期）：登录权限/表单录入/MongoDB式看板
- 模块6 拓展增值：3D非遗展厅/文创联动
一期=React+静态JSON+API调用；二期=后端+MySQL+向量库+后台。

## 项目定位
乐山乡土文化智能数字地图平台。以交互式地图 + 文化智能体呈现 11 区县的地方志、文物古迹、非遗民俗、历史人物。
主题风格：中式古典（印章、卷轴、宣纸配色），动效靠 framer-motion。

## 技术栈
React 19 + Vite 8 + react-router 7 + framer-motion + lucide-react + leaflet/react-leaflet（MapPage 已实际使用）。
纯手写 CSS，无 Tailwind。脚本：dev / build / preview / lint(oxlint)。

## 关键约定
- 数据全部放 `src/data/*.json`，**每条必须带 `source` 出处链接**（src/data/README.md 明文规定，不可违反）。
- **每条必须有图**：页面代码 `item.images[0]` / `f.image` 无任何空值容错，留空会渲染破图。无实拍图时用水墨插画并标 `imageNote`，绝不允许把插画说成史料照片。
- **人物配图铁律**（2026-10-30 两轮整治后）：①一人一图，禁止多人共用一张通用风景照顶包（曾出现李冰/陆游/邵博共用乌尤寺照）；②古代人物优先用**传世画像/古籍拓本/专属塑像**（苏轼=叶衍兰像、陆游=放翁遗像拓本、李冰=李冰父子雕塑、余子俊=塑像、邓通=古画），实在无影像的（何栗/皇甫坦）保留水墨示意图并注明"无存世影像"；③与本人有关的纪念地照（韦皋=大佛完工、邵博=乌尤山名句）可用但 imageNote 必须写"图为X而非本人影像"；④30 位 figures 全部有 imageNote。可靠图源链路：360 图片搜索 API（image.so.com/j?q=）、京报网、gov.cn 文旅局、乐山新闻网；sohu 配图常有张冠李戴必须目视验证。
- **人物配图优先真实影像**（2026-10-30 用户明确要求）：能找到实拍/历史照片的一律换真实图，imageNote 写成"实拍/历史照片：…（场景＋来源＋图注）"；仅古人无存世影像时才保留插画，且 imageNote 必须写"无存世影像，图为水墨示意图（非史料照片，非写实肖像）"。**换图只改 figures.json 的 image 指向新文件，绝不删除或覆盖旧图文件**——用户对"乱删东西"高度敏感。
- 坐标 lat/lng 取自高德，新补的马边条目坐标为估算，待高德实点复核。
- 数据字段取值固定：relics.level（全国重点/省级/市级/A级景区）、heritage.level（国家级/省级/市级非遗）。
- 坐标取自高德地图，字段为 lat / lng。relics 与 heritage 均已补齐 lat/lng/images，供地图打点。
- 页面级 CSS 与页面同名同目录（如 `pages/MapPage.css`）。

## 数据规模（截至 2026-10-31 01:05）
counties 11 / relics 29 / heritage 32 / figures 30 / customs 17 / timeline 63 / scenic 26 / foods 23 / routes 4，主体共 **235 条**（quiz 24 题另计）。
**七类（文物/非遗/人物/民俗/大事/景点/美食）覆盖：11 区县全部无空块**（2026-10-31 复核并补齐）
市中区46 / 犍为26 / 马边25 / 峨边20 / 井研18 / 金口河17 / 夹江16 / 沙湾16 / 峨眉山13 / 沐川14 / 五通桥9。
仍偏薄：五通桥 9、峨眉山 13、沐川 14。
⚠️ 早期笔记里"11 区县七类无空块"的口径不含 timeline/scenic/foods，是错的；以本条为准。统计脚本见当日日志。
**配图来源标注**：figures 30 条已逐张核实；relics/heritage/scenic/foods/customs 共 75 条已批量补 imageNote（AI 生成档 / 待人工复核档），鉴别方法见 2026-10-31 日志（魔数+尺寸+共用排查）。
**补数据的权威一手源（均已 curl 验 200）**：
- 乐山市文化馆《乐山市国家、省、市非遗名录情况》 http://lsswhg.org.cn/web/view/C49F2DFCFAB37DDE.html ← 查各县非遗级别最快
- 市中区新闻网 https://szq.leshan.cn/ （嘉州大庙会等市级非遗）、锦江区图书馆地方文献 http://www.jjqlib.cn/html/2014/difangwenxian_1202/838.html（峨眉山物产）
- 峨眉山佛教网 http://www.emsfj.com/ （峨眉山寺院沿革）
- ⚠️ 四川省情网 scdfz.org.cn / scdfz.sc.gov.cn 于 2026-10-31 起 curl 返回 000，已失效；旧数据中 30 条该域名链接已统一替换为 scsqw.cn（www.scsqw.cn / scsqw.cn / www.scsqw.org.cn 均 curl 验 200）
- 各区县政府门户（eb.gov.cn / jkh.gov.cn / jingyan.gov.cn / mabian.gov.cn）
- figures.json（历史人物）、customs.json（民俗节庆）
- scenic.json（景点：id/name/county/grade/category/ticket/highlight/desc/image/source）
- foods.json（美食：id/name/county/category/taste/desc/image/source）

## 目录速查
- `src/App.jsx`：13 条路由（/、/fengwu、/travel、/map、/study、/search、/library、/figures、/contribute、/timeline、/ai、/county/:id、/detail/:type/:id）
- `src/utils/knowledge.js`：本地 RAG 检索层，8 类数据压平成 docs（含 scenic/foods/routes），名称命中 + bigram 重叠打分；导出 `search`(topK) / `searchAll`(类别+区县筛选，返回 {d,score}) / `findDoc` / `docBody`
- `src/components/AIWidget.jsx` + `.css`：全局悬浮 AI 入口（第二个入口），右下角印章球 + 抽屉，4 角色切换，参考来源可跳详情；`location.pathname === '/ai'` 时自动隐藏
- `src/utils/agents.js`：三智能体人格 + buildSystemPrompt（强制只据参考资料作答）+ localReply 兜底
- `src/utils/llm.js`：DeepSeek/OpenAI 兼容调用（fetch `api.deepseek.com/chat/completions`）；key 来源优先级 localStorage(`llm_api_key`) → `.env.local` 的 `VITE_DEEPSEEK_API_KEY`（本地注入），均无则降级本地模板。`.env.local` 已被 .gitignore 排除，key 绝不入库
- `src/components/Layout.jsx`：导航 + "题名留印"印章交互；移动端（≤1024px）导航为可横向滑动标签条（overflow-x:auto + 两端渐隐遮罩），**不用汉堡抽屉**
- `src/components/CircularCarousel.jsx`：963 行 3D 环形轮播，preset 支持 cylinder/orbit/wheel/panorama；兜底数据已换成 10 张本站乐山实景图（原先是 Unsplash 示例，已清）
- `src/pages/FiguresPage.jsx` + `.css`：乡土名人谱 /figures，朝代+区县双筛选、名录/朝代双视图、详情弹窗、`?p=&county=` 深链
- `src/components/StudyPoster.jsx` + `.css`：Canvas 750×1180 研学成果海报（宣纸底纹 + 印章 + 站点清单），可下载 PNG；**底部嵌入路线分享二维码**（qrcode.toDataURL 异步绘制）
- `src/pages/ContributePage.jsx` + `.css`：文脉共建 /contribute，五类线索提交表单 + 我的提交（localStorage `jz-clues`）+ 共建公约
- `src/pages/Fengwu.jsx`：301 行，三章长卷（大佛/小火车/彝族），图模式 photo / blur（cut 模式因 train_cut.png 被误删已停用）
- `src/pages/MapPage.jsx`：219 行，左栏检索筛选 + 右栏 leaflet 舆图，含区县边界 GeoJSON、飞行定位、重置视图
- `src/pages/CountyPage.jsx`：174 行，Hero + 建置沿革 + 四项统计 + 文物/非遗/人物/民俗分区
- `src/pages/DetailPage.jsx`：120 行，大图头 + 详细介绍 + 档案信息侧栏 + 同区县相关
- `src/pages/TimelinePage.jsx`：88 行，左右交错时间轴 + 前六区县筛选
- `src/pages/TravelPage.jsx`：379 行，景点/美食双板块 + 分类 tabs + 详情模态框
- `src/pages/AIPage.jsx`：278 行，四角色对话 + 模型设置弹窗 + 参考来源引用 + 上下文绑定芯片
- `src/pages/SearchPage.jsx` + `.css`：全局检索页 /search，跨 8 类 217 条（213 条目 + 4 路线），类别 chips + 区县下拉 + 关键词高亮 + 相关度；空态固定文案"暂无对应地方志记载"。结果跳转规则：relics/heritage→/detail，scenic/foods→/travel，routes→/study，其余→/county/:id
- `src/data/leshan-bound.json` / `leshan.geojson`：区县行政边界（同为 93K，疑似重复，仅 bound 被 import）
- `src/pages/StudyPage.jsx`：研学页，站点打卡（localStorage `jz-visit-${rid}-${order}`）+ 打印手册（封面/签字页）+ 成果海报 + `?route=` 分享深链；**知识测验双模式**（本条路线 / 综合闯关：洗牌+称号+薄弱路线建议+重新闯关）+ **二维码分享弹窗**（qrcode.toCanvas）
- `src/pages/LibraryPage.jsx` + `.css`：分类资源库 `/library`，八类目（文物/非遗/人物/民俗/大事/景点/美食/研学路线）×11区县统一浏览；类目切换 + 区县筛选 + 排序（默认/名称/区县）+ 卡片跳详情；无图条目显示类目首二字占位；出处为 URL 时渲染「出处↗」可新窗口打开

## 当前进度（截至 2026-10-31 15:00）
模块0 基础基座 100%（含 /library 分类资源库页）；模块1 研学教育 100%（四件套+综合闯关+二维码分享）；模块2 AI智能体 100%（直连 DeepSeek 已实连验证，.env.local 注入）；模块3/4 部分就绪；手机端 H5 适配已做全面体检+共性问题补强。
页面共 13 个路由：Home/Fengwu/Travel/Map/Study/Search/Library/Figures/Contribute/Timeline/AI/County/Detail。
git 已建库，最新存档点 3cce101（模块2 状态条+gitignore）。此后还有：模块1增强(0a7969a)、DeepSeek 实连(.env.local 注入，源码改 AIPage/AIWidget 两处 env 回退 + 本轮手机端 CSS 补强) **未提交**，下一轮可一并提交。
主体数据 235 条 + quiz 24 题。
运行时依赖 qrcode（客户端生成二维码）已安装入 bundle。
.gitignore 已加 `.env`/`.env.*` 排除；.env.local 存 DeepSeek key（不入库、不硬编码、不写记忆文件）；代码 key 读取优先级：网页设置(localStorage) → env。

## ⚠️ 操作禁忌
- **不要直接跑 `vite build`**：会先清空 dist/，用户已明确否决该删除行为。要重建须换输出目录或先备份 dist。
- **移动端导航不要用汉堡（三条线）下拉菜单**：用户明确反对。改为可横向滑动选择的标签条（2026-10-31 已改，见 Layout.css ≤1024px）。

## 移动端适配偏好
- 用户反馈网页在手机上"看起来很奇怪"，重点关注：导航形态（已改滑动标签条）、容器内边距（≤600px 缩到 16px）。
- 2026-10-31 15:00 已做**全面手机端体检 + 共性问题补强**：全局 `body{overflow-x:hidden}` 兜底横向溢出；Home 轮播框降高(380→360/300/260px)+hero 收紧；AIPage/TimelinePage 顶部内边距收紧。各页面本已有 560–760px 响应式（网格塌缩/地图竖排/模态框限高/时间轴单列），经核无 100vw/超大固定宽/nowrap 等溢出源。
- 若用户后续**具体点名**哪个页面别扭（某块排版/字号/间距），再针对性精修；盲改易过犹不及。

## 已知待办（相对竞赛需求的差距）
**✅ 2026-10-29 21:40 已完成一批**
- 详情页 AI 上下文绑定：DetailPage 跳 /ai 时带 `state.question + state.context`，AIPage 用 `findDoc` 把该条目置顶为 pinned 参考资料，并显示"已绑定 / 解除绑定"芯片；跳转还可带 `state.agent` 直切角色
- 新增第 4 智能体「史料勘误助手」reviewer（agents.js，四段式输出【一致】【冲突】【无记载】【勘误建议】），AGENT_ORDER 4 角色，卡片网格改 auto-fit
- knowledge.js 纳入 scenic / foods 两类（共 7 类 132 条），docBody 加分支，新增导出 findDoc(type, id)
- CountyPage 新增"历史大事记"时间轴 + 人物 story 段 + 出处链接；区县页显示 counties.source
- counties.json 11 条补齐 source（四川省情网 https://www.scsqw.cn/scdqs/sxdq/lss/ ，已 curl 验 200）+ sourceName
- TravelPage：补齐"自然奇观/主题展馆/乡村私房菜"三档筛选；统计条改动态计算（收录A级景区 15、世界级遗产 3）；"问文旅向导"带上下文跳转；来源是 URL 才渲染成链接
**✅ 2026-10-30 11:45 第二轮数据补齐**
- 峨边 3→20、金口河 2→15、沙湾 3→15、井研 3→18；四县 counties 的 intro/history/tags/notables 全部重写
- 新生成 31 张水墨插画（`ebian-*` / `jkh-*` / `shawan-*` / `jingyan-*`），全部标 imageNote
- 数据总规模 156 → 213 条，**11 区县全部"七类无空块"**
**✅ 2026-10-30 12:15 研学模块（模块1）建成**
- `src/data/routes.json` 4 条路线 / 22 站（犍为古城·儒家文脉、夹江纸乡·非遗手作、金口河·成昆铁路红旅、嘉州古城·三江文脉），每站带 task/think/minutes，点位用 refType+refId 引用现有数据（零死链）
- `src/data/quiz.json` 24 道选择题，每题 4 选项 + 解析 + source，答案均可从已入库史料推出
- `src/pages/StudyPage.jsx`：Leaflet polyline 串联站点 + 序号标记、任务卡、知识测验（判分/解析/重做）、研学笔记（localStorage）、打印导出
- knowledge.js 纳入 routes 类，AI 可回答"有哪些研学路线"
**✅ 2026-10-30 12:40 批次 A 收口**
- 全局检索页 /search（SearchPage.jsx + CSS）：跨 8 类 217 条，chips + 区县筛选 + 高亮 + 相关度；空态"暂无对应地方志记载"
- 全局悬浮 AI 入口（AIWidget）：右下角印章球 + 抽屉，4 角色，/ai 页自动隐藏
- Home 搜索框改为跳 /search?q=（示例问题 chip 仍走 AI 发问）；Layout 导航加"全域检索"（8 项，nav-link 间距收紧到 13px/8px）
**✅ 2026-10-30 22:10 名人谱 + 批次B/C + 人物 +9**
- `/figures` 乡土名人谱建成（双视图 + 详情弹窗 + 深链），`figures.json` 21 → **30 条，11 区县人物全部非零**
  - 新增：夹江余子俊/皇甫坦/杨占尧、沐川陈焕彬、峨眉山王超、金口河徐文科 + 关村坝隧道廿八英烈、五通桥李琼久 + 程雪门
  - 市中10 夹江3 井研3 五通桥3 沙湾2 金口河2 犍为2 马边2 峨边1 沐川1 峨眉山1
- 批次 B 研学闭环：站点打卡 + 打印手册（A4 封面/任务卡/签字页）+ Canvas 成果海报 + `?route=` 分享深链
- 批次 C 社区共建 /contribute：五类线索表单 + 我的提交 + 共建公约；Home 入口扩到 9 个，页脚加 footer-links
- CircularCarousel 的 Unsplash 兜底替换为本站乐山实景图
- ⚠️ 清理图片时误删 `train_cut.png`（被 Fengwu 引用）→ 第贰章改用 `train_raw.jpg` + mode 'photo'；**清理 public/images 前必须先 grep 引用**
**仍待做**
- 社区共建仅前端（localStorage），缺后端审核台（二期，模块5 一并做）
- 地图区县色块点击只选中，需点 → 才进主页
- ✅ scenic 17 + foods 10 的 source 已全量改为可达官方 URL（leshan.gov.cn / szq.leshan.cn / lsrbs.net / jjqlib.cn / emsfj.com 等，均 curl 验 200）；figures/timeline 中 30 条失效 scdfz.sc.gov.cn 已统一替换为 scsqw.cn（2026-10-31）
- 新补四县与马边的 lat/lng 为估算值，待资料组用高德实点复核
- 峨眉山（7 条）、五通桥（人物已补到 3，其他类目仍薄）
- 管理后台（5）、3D展厅（6）为二期
- `.tmp-build-check/` 与 `.build-check/` 残留，清理需用户授权

## 协作方式（重要）
用户在豆包与我之间交替开发：先在豆包上做出大部分，再找我接手，之后可能再回豆包。
- **所有 AI 读写的是同一份磁盘文件**，不存在格式锁定，可自由交接。
- 风险是上下文不同步：豆包记得的是它自己产出过的代码，不知道我改了什么。交接时必须给出**当前文件原文**，而不是"接着上次改"。
- 项目**已是 git 仓库**（2026-10-31 初始化），可提交存档点回滚；用户不熟悉命令行，每次介入留意当前 git 状态即可。
- 用户不熟悉命令行与版本控制，主要靠豆包网页对话式开发，会担心"改了会不会弄坏现有成果"。解释技术概念时用生活化比喻（如"照相簿""存档点"），并明确说明操作是否可逆、文件会不会被移动。

