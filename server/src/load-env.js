/**
 * 显式加载 server/.env，且必须在任何读取 process.env 的模块之前 import。
 *
 * 背景：过去后端从未加载 .env，JWT_SECRET 一直回退到硬编码 'dev-secret'，
 * 本地无感，但部署到公网后任何人都能用这个公开默认值伪造管理员 JWT。
 * 这里按「本文件所在目录」定位 .env，因此本地 npm start（cwd=项目根）
 * 与 pm2（cwd=server）都能正确读到。
 *
 * 注意：不会覆盖启动环境里已存在的变量（pm2 env / systemd Environment 优先）。
 */
import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const result = dotenv.config({ path: path.join(serverDir, '.env') })

if (result.error && process.env.NODE_ENV === 'production') {
  console.error('[配置] 生产环境未找到 server/.env：' + path.join(serverDir, '.env'))
}
