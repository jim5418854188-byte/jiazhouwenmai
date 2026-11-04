// 一体启动脚本：同时拉起后端 API 与前端 vite 开发服务器（带热更新）。
// 用法（项目根目录）：npm run dev:all   退出：Ctrl+C 一并关闭前后端。
// 仅依赖 Node 内置 child_process，无需额外安装包。
import { spawn } from 'node:child_process'

const procs = []

function run(name, command, args, cwd) {
  const p = spawn(command, args, { cwd, shell: true, stdio: 'inherit' })
  p.on('error', (e) => console.error(`[${name}] 启动失败: ${e.message}`))
  p.on('exit', (code, signal) => {
    console.log(`[${name}] 进程退出 (code=${code}, signal=${signal})`)
  })
  procs.push(p)
  return p
}

console.log('========================================')
console.log('  嘉州文脉 · 前后端一体启动')
console.log('  后端 API  : http://localhost:8787')
console.log('  前端开发  : http://localhost:5173')
console.log('  退出请按 Ctrl+C（前后端会一起关闭）')
console.log('========================================')

// 后端（其依赖在 server/node_modules，故 cwd 设为 server）
run('server', 'node', ['src/index.js'], 'server')

// 前端 vite 开发服务器（HMR，无需先构建）
run('web', 'npm', ['run', 'dev'], '.')

function shutdown() {
  console.log('\n正在关闭前后端…')
  procs.forEach((p) => {
    try {
      p.kill('SIGINT')
    } catch {
      /* 忽略 */
    }
  })
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
