#requires -Version 5.1
# 嘉州文脉增量升级 2026-12-04（智能体新发现 + 配图候选 + 详情页兜底）
# 在服务器上以管理员 PowerShell 执行本脚本；脚本位于升级包根目录内。
$ErrorActionPreference = 'Stop'

$upgradeRoot = $PSScriptRoot
$siteRoot    = Split-Path $upgradeRoot -Parent
$serverRoot  = Join-Path $siteRoot 'server'
$releaseDir  = Join-Path $siteRoot 'release'
$taskName    = 'JiazhouWenmai'

function Log($msg) { Write-Host "[升级] $msg" -ForegroundColor Cyan }
function Die($msg) { Write-Host "[失败] $msg" -ForegroundColor Red; throw $msg }

Log "项目根：$siteRoot"

# 0) 前置检查：绝不覆盖一个不完整的包
if (-not (Test-Path (Join-Path $siteRoot 'server\.env'))) { Die "server\.env 不存在，停止（拒绝裸部署）" }
if (-not (Test-Path (Join-Path $upgradeRoot 'release\index.html'))) { Die "升级包 release\index.html 缺失" }
if (-not (Test-Path (Join-Path $upgradeRoot 'data\discoveries.json'))) { Die "升级包 data\discoveries.json 缺失" }
if (-not (Test-Path (Join-Path $serverRoot 'prisma\dev.db'))) { Die "线上数据库 prisma\dev.db 不存在" }

# 1) 停计划任务 + 停本项目 node，避免 SQLite 被占用
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
$taskWasRunning = $false
if ($task) {
    $taskWasRunning = ($task.State -eq 'Running')
    if ($taskWasRunning) { Stop-ScheduledTask -TaskName $taskName; Log "已暂停计划任务 $taskName" }
}
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like '*jiazhou-wenmai*' }
foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue; Log "已停止 node PID $($p.ProcessId)" }
Start-Sleep -Seconds 2

# 2) 备份数据库与密钥（保留线上全部用户数据）
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupDir = Join-Path $siteRoot "_backup-$stamp"
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
Copy-Item (Join-Path $serverRoot 'prisma\dev.db') (Join-Path $backupDir 'dev.db') -Force
Copy-Item (Join-Path $serverRoot '.env') (Join-Path $backupDir '.env') -Force
Log "已备份数据库与 .env → $backupDir"

# 3) 覆盖前端静态文件（覆盖式，不删除旧 assets）
New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null
Copy-Item (Join-Path $upgradeRoot 'release\*') $releaseDir -Recurse -Force
Log "前端已更新（$releaseDir）"

# 4) 覆盖整个后端源码（线上跨越 11-23 → 12-04 共 45 次提交，整目录同步最稳）
#    绝不动 .env、dev.db、node_modules
$srcDir = Join-Path $upgradeRoot 'server\src'
if (-not (Test-Path (Join-Path $srcDir 'index.js'))) { Die "升级包 server\src 不完整" }
Copy-Item (Join-Path $srcDir '*') (Join-Path $serverRoot 'src') -Recurse -Force

$map = @(
    @('server\prisma\schema.prisma',              'prisma\schema.prisma'),
    @('server\scripts\import-discoveries.mjs',    'scripts\import-discoveries.mjs')
)
foreach ($m in $map) {
    $src = Join-Path $upgradeRoot $m[0]
    $dst = Join-Path $serverRoot $m[1]
    if (-not (Test-Path $src)) { Die "升级包缺少 $($m[0])" }
    $dstDir = Split-Path $dst -Parent
    New-Item -ItemType Directory -Path $dstDir -Force | Out-Null
    Copy-Item $src $dst -Force
}
Log "后端代码已更新（整目录 src + schema + 导入脚本，未触碰 .env / dev.db）"

# 5) 重建 Prisma 客户端 + 增量加表（不删数据）
Push-Location $serverRoot
try {
    Log "执行 prisma generate ..."
    & npx prisma generate
    if ($LASTEXITCODE -ne 0) { Die "prisma generate 失败" }

    Log "执行 prisma db push（只加表/加字段，不重置数据）..."
    & npx prisma db push --skip-generate
    if ($LASTEXITCODE -ne 0) { Die "prisma db push 失败" }

    # 6) 增量导入已审核的新发现（按 fingerprint 去重，不覆盖线上审核结果）
    $jsonPath = Join-Path $upgradeRoot 'data\discoveries.json'
    Log "导入智能体新发现数据 ..."
    & node scripts/import-discoveries.mjs $jsonPath
    if ($LASTEXITCODE -ne 0) { Die "导入新发现失败" }
}
finally { Pop-Location }

# 7) 恢复服务（watchdog 会在 5 秒内自动拉起 node）
if ($task) {
    if ($taskWasRunning) { Start-ScheduledTask -TaskName $taskName; Log "已恢复计划任务 $taskName" }
    else { Log "计划任务原本未运行，请手动启动（taskschd.msc）" }
} else {
    Log "未找到计划任务 $taskName，请在服务器上手动启动 node"
}
Start-Sleep -Seconds 10

# 8) 远程验收（本机回环）
try {
    $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8080/api/health' -TimeoutSec 10
    Log "健康检查：$($health | ConvertTo-Json -Compress)"
} catch { Die "健康检查失败：$($_.Exception.Message)" }
try {
    $disc = Invoke-RestMethod -Uri 'http://127.0.0.1:8080/api/discoveries?limit=3' -TimeoutSec 10
    Log "新发现接口：ok=$($disc.ok) 条数=$($disc.data.Count)"
} catch { Die "新发现接口失败：$($_.Exception.Message)" }
try {
    $board = Invoke-RestMethod -Uri 'http://127.0.0.1:8080/api/daily-board' -TimeoutSec 10
    Log "今日清单：打卡 $($board.board.spots.Count) 个 / 小店 $($board.board.shops.Count) 家 / 新收录 $($board.board.freshCount) 家"
} catch { Die "今日清单接口失败：$($_.Exception.Message)" }

Log "===== 升级完成 ====="
Log "前端入口：http://118.31.124.173:8080/"
Log "数据备份：$backupDir（确认站点正常后再清理，脚本不会自动删除）"
