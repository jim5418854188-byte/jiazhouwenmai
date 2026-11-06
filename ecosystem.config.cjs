// pm2 进程守护配置（在服务器项目根目录执行：pm2 start ecosystem.config.cjs）
// 说明：JWT_SECRET / DATABASE_URL 由 server/.env 提供，不写进这里，避免明文进版本库。
module.exports = {
  apps: [
    {
      name: 'jiazhou-wenmai',
      cwd: '/var/www/jiazhou-wenmai/server',
      script: 'src/index.js',
      interpreter: 'node',
      instances: 1,
      exec_mode: 'fork', // SQLite + 单进程，勿开 cluster
      env: {
        NODE_ENV: 'production',
        PORT: 8787,
        HOST: '127.0.0.1', // 只监听本机，由 Nginx 反代；安全组不必开放 8787
        STATIC_DIR: '/var/www/jiazhou-wenmai/release', // 干净发布目录；源码不在 web 根内
      },
      max_memory_restart: '450M', // 2G 机器留出余量，防止异常内存增长拖垮系统
      out_file: '/var/log/jiazhou-wenmai/out.log',
      error_file: '/var/log/jiazhou-wenmai/err.log',
      merge_logs: true,
      time: true,
      autorestart: true,
      watch: false,
    },
  ],
}
