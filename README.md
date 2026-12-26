# 嘉州文脉 · 乐山乡土文化智能数字地图

乐山市 11 个区县的乡土文化智能数字地图平台。核心是「交互式地图 + 多角色 RAG 文化智能体 + 乡土研学」，覆盖文物古迹、非遗、历史人物、民风民俗、研学路线、嘉州好店等内容。

> **边界铁律**：只做乐山市 11 个区县，不扩展到市外。

## 技术栈

- **前端**：React 19 + Vite + React Router 7 + Framer Motion + Leaflet，手写 CSS
- **后端**：独立 `server/` 目录，Express + Prisma 6 + SQLite + JWT
- **大模型**：DeepSeek（服务端代理，访客无需填 key；无 key 时降级本地检索）

## 快速开始

```bash
# 1. 前端依赖
npm install

# 2. 后端依赖
npm --prefix server install

# 3. 后端环境：在 server/ 下建 .env（切勿提交到 Git）
#    字段见下方；若无 .env.example 就手动新建
npm --prefix server run prisma:generate
npm --prefix server run db:push

# 4. 一键同时启动前端(5173/5174) 与后端(8787)
npm run dev:all
```

后端 `server/.env` 需要的字段：

```
DATABASE_URL="file:./dev.db"
JWT_SECRET="至少32位的随机字符串"
DEEPSEEK_API_KEY="你的 DeepSeek key"
SUPER_ADMIN_PHONE="超管手机号"
SUPER_ADMIN_PASSWORD="超管初始密码"
```

## 今日去吃

更新旧项目时，先按上方第 3 步生成 Prisma 客户端并同步数据表，再重启后端。新增的 `food_interests` 表用于统计近七天的「想吃」。

- 北京时间 06:00 检查乐山本地媒体，服务当天稍晚启动时会补跑。管理员可在 `/admin/discoveries` 查看任务结果、核对原文和采纳配图。社区提交的小红书、抖音链接仅供人工核验，不抓取原帖。
- 首页「今日去吃」统一使用按菜品或品类匹配的简笔画，未知品类使用餐具图案。后台保留已采纳的原文配图链接，餐饮卡片不加载照片。
- 首次启动和每天北京时间 06:30，后端检查[恒旅网新发布的指南](https://www.henglvwang.cn/information/zuixinyaowen/)、[乐山美食指南](https://www.henglvwang.cn/information/zuixinyaowen/2024/0531/4751.html)、[市中区名录](https://www.henglvwang.cn/information/zuixinyaowen/2024/0924/4840.html)和[沙湾发布的福禄美食地图](https://rmt.leshan.cn/html/a1100/2025/11/14/1989155856939991042_share.html)。只有包含乐山区县和具体门牌的餐饮条目才会自动收录。去重时保留已审核、待审和已撤下的决定。同步失败保留原库，管理员可在「新发现审核」查看结果、重试和撤下门店。原文年份仅表示收录时间，营业状态请另行确认。
- 每批展示 8 家站内店，可再补充最多 4 家「高德发现」。站内清单包含 36 家常设店、名录新增和已通过的有效线索。首批优先避开此前 6 天的首批名单。点「换一批」依次浏览全库，优先把上一批没有的口味放在前面。以 152 家为例，连续 19 批覆盖全库后进入下一轮。纯前端离线模式只轮换内置店铺。
- 页面可见时每 5 分钟同步人气并自动换批。鼠标停留或键盘焦点在卡片内时暂停换批。同一标签页刷新网页时继续下一批，从详情返回时保留当前批次。切回页面或恢复网络时补同步，北京时间零点换当天清单。标签页只记录日期、批次和页面启动时间。
- 清单、商户查询和「想吃」接口共用从 0 开始的 `batch` 参数。后端按当日快照核对门店。近七天审核入库标为「本周新收录」，不表示最近开业。站内人气按匿名浏览器计数，同一浏览器七天内每店计一次，至少三次才可显示人气标记。
- 后端可选配置 `AMAP_WEB_KEY`。按[高德官方步骤](https://lbs.amap.com/api/webservice/create-project-and-key)申请「Web 服务」Key，填入 `server/.env` 并重启后端。列表可见且用户停留时按批调用[地点搜索](https://lbs.amap.com/api/webservice/guide/api-advanced/newpoisearch)。每批最多两次库外搜索和八次站内门店核对，持续停留在同一批时每半小时重新查询。高德调用会使用接口配额，密钥留空可完全停用。
- `/api/daily-board/explore` 按菜品和 11 个区县轮换，逐轮翻页，过滤站内门店、待审和已撤下的线索。每次最多展示 4 条附高德详情链接的实时结果，单独标明来源。站内门店通过 `/api/daily-board/business` 查询，唯一匹配才展示评分、人均或营业时间。按照[高德服务协议](https://lbs.amap.com/pages/terms)，两类查询只展示当前结果，不写入数据库、浏览器存储或缓存。仅站内店参与「想吃」统计。无密钥或无匹配时仍有地图搜索入口。
- `DISCOVERY_AUTO=0` 停用自动发现。开发环境默认用规则提取，生产环境有 DeepSeek 密钥时默认开启模型补充。可用 `DISCOVERY_USE_MODEL=0` 关闭，或设为 `1` 开启，每次至多请求三篇，可能产生模型费用。
- 修改选店算法后运行 `node scripts/sync-server-daily.mjs`。执行 `node scripts/check-board.mjs`、`node scripts/check-discovery.mjs` 和 `node scripts/check-food-api.mjs` 可分别检查推荐、采集和接口。接口测试使用独立临时库与模拟高德响应。

## 研学路线导航

- 在 `server/.env` 里配置与「今日去吃」共用的 `AMAP_WEB_KEY` 并重启后端。使用高德「Web 服务」类型的 Key，勿写入前端。留空时，研学页仍提供课程示意点和按名称打开高德搜索的入口。
- 打开 [犍为研学导航示例](http://localhost:5173/study?route=route-qianwei&nav=1)，或在「研学」选择路线后点「高德导航」。任务卡可直接选中对应到访点。同一场地的连续任务合并导航，停留与打卡仍分开。
- 导航面板进入视口后，后端按区县调用[高德地点搜索](https://lbs.amap.com/api/webservice/guide/api-advanced/newpoisearch)，优先使用入口坐标。重名、非固定场地和暂停开放的项目需核实集合点。可按「仅规划已确认地点」预览缩短的行程。刷新导航会重新匹配地点。
- 每个到访点查询一次，每对相邻且不同的已选点调用一次[高德路径规划](https://lbs.amap.com/api/webservice/guide/api/newroute)，有已确认地点时另请求一张[高德静态地图](https://lbs.amap.com/api/webservice/guide/api/staticmaps)。重新算路和搜索也会使用配额。行程表按研学停留加站间交通估算，未确认的路段保持待定。超过 10 站按段查看，相邻两段共用一个衔接站，逐段确认后合计全程用时。
- 「高德查看本段」带上两端地点。「从当前位置导航」和「手机扫码」使用[高德导航链接](https://lbs.amap.com/api/uri-api/guide/travel/route)，由手机高德定位、确认起点并开始导航。网站不请求设备定位，不保存高德路线或地点结果。上车前请核对实际集合地、开放情况及路况。
- `node scripts/check-study-navigation.mjs` 可离线检查课程映射、选点校验、分段路线、导航链接和行程时间表。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev:all` | 同时启动前后端开发服务 |
| `npm run lint` | 代码检查 |
| `node scripts/check-plan.mjs` | 行程引擎回归测试（改行程算法必跑） |
| `node scripts/check-board.mjs` | 每日清单回归测试 |
| `node scripts/check-board-refresh.mjs` | 模拟自动刷新、跨日和前后台切换 |
| `npm run release` | 构建可发布的生产包（**不要用裸 `vite build`**，见下方） |

## 协作约定（给共建者）

1. **分支开发**：不要直接改 `main`。开分支改完提 Pull Request，合并前跑一遍 lint 和回归脚本。
2. **不碰密钥**：`.env`、`.env.local`、`dev.db`、任何 token 都已加入 `.gitignore`，**永远不要**提交真实密钥或用户数据。
3. **数据出处**：`src/data/*.json` 每条必须带 `source` 出处；配图只用真实出处的照片，找不到就用标注清楚的示意图，**绝不用 AI 生成图冒充史料照片**。
4. **合规**：不抓取、不镜像抖音/小红书原帖；官方媒体只存标题+链接+来源。
5. **坐标系**：只做乐山，区县边界和点位坐标见 `docs/坐标复核清单-*.md`，估算坐标不得在答辩中称实测。

## 部署提示

- 生产构建必须走 `node scripts/release.mjs <新目录>` —— 它会清空密钥、扫描 `sk-`、白名单复制。**禁止裸 `vite build` 清空 dist**（会把本地密钥烘进 JS）。
- 服务器为 Windows Server，前端静态由 Node 从磁盘现读。纯前端改动只需覆盖 `release/`，动后端接口才需完整升级。
- 详细部署文档见 `docs/`。

## 项目结构

```
src/            前端源码（页面 / 组件 / 数据 / 工具 / 样式）
server/         后端（Express + Prisma + 定时任务）
  prisma/       数据模型
  src/jobs/     每日推荐、每周智能体发现等定时任务
scripts/        构建、回归、数据导出、升级辅助脚本
docs/           设计文档、部署文档、演示稿
public/images/  配图资源
```

有问题在 Issue 里提，或联系项目负责人。
