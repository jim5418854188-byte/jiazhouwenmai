/**
 * 显式加载 server/.env，且必须在任何读取 process.env 的模块之前 import。
 *
 * 背景：过去后端从未加载 .env，JWT_SECRET 一直回退到硬编码 'dev-secret'，
 * 本地无感，但部署到公网后任何人都能用这个公开默认值伪造管理员 JWT。
 * 这里按「本文件所在目录」定位 .env，因此本地 npm start（cwd=项目根）
 * 与 pm2（cwd=server）都能正确读到。
 *
 * 生产环境保持启动变量优先。开发环境下避免把继承的单独密钥发给项目指定的另一家模型服务。
 */
import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const inheritedProvider = process.env.DEEPSEEK_BASE_URL
const result = dotenv.config({ path: path.join(serverDir, '.env') })

if (process.env.NODE_ENV !== 'production' && !inheritedProvider && result.parsed?.DEEPSEEK_BASE_URL) {
  const { DEEPSEEK_BASE_URL: base, DEEPSEEK_API_KEY: key, DEEPSEEK_MODEL: model } = result.parsed
  if (!/^https:\/\/api\.deepseek\.com(?:\/|$)/i.test(base)) {
    process.env.DEEPSEEK_API_KEY = key || ''
    if (model) process.env.DEEPSEEK_MODEL = model
  }
}

if (result.error && process.env.NODE_ENV === 'production') {
  console.error('[配置] 生产环境未找到 server/.env：' + path.join(serverDir, '.env'))
}
