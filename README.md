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

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev:all` | 同时启动前后端开发服务 |
| `npm run lint` | 代码检查 |
| `node scripts/check-plan.mjs` | 行程引擎回归测试（改行程算法必跑） |
| `node scripts/check-board.mjs` | 每日清单回归测试 |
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
