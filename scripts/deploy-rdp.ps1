# 嘉州文脉 · 远程桌面一键部署  |  Windows Server 2025 数据中心版 64 位中文版
# 前提：已把 嘉州文脉-公网部署包-*.zip 复制到 C:\inetpub\wwwroot
# 运行：管理员身份打开【Windows PowerShell 5.1】，整段粘贴；或存成 .ps1 后
#       powershell -ExecutionPolicy Bypass -File .\嘉州文脉-远程桌面部署.ps1
# 说明：这是「最小可跑版」——解压 + 生成 .env + 建库 + 启动，前台运行。
#       需要开机自启 / 崩溃自动拉起 / HTTPS / IIS 反代，请用桌面那份
#       《嘉州文脉-Windows部署.ps1》（功能完整版）。

$ErrorActionPreference = 'Stop'
$www  = 'C:\inetpub\wwwroot'
$site = Join-Path $www 'jiazhou-wenmai'
$Port = 80                       # 80 被 IIS 占用就改成 8080

# ── 0) 环境检查 ──────────────────────────────────────────────
$nodeExe = Get-Command node     -ErrorAction SilentlyContinue
$npmExe  = Get-Command npm.cmd  -ErrorAction SilentlyContinue
$npxExe  = Get-Command npx.cmd  -ErrorAction SilentlyContinue
if (-not $nodeExe -or -not $npmExe -or -not $npxExe) { throw '先装 Node.js 20/22 LTS x64，装完重开 PowerShell' }
if (-not (Test-Path "$env:windir\System32\msvcp140.dll")) { throw '先装 Microsoft Visual C++ Redistributable 2015-2022 x64（Prisma 引擎需要）' }
New-Item -ItemType Directory -Path $www -Force | Out-Null

# ── 1) 解压到隔离子目录 ──────────────────────────────────────
# 绝不摊在 wwwroot 根：那里的 server\.env 与源码可能被 IIS 默认站点发到公网
$zip = Get-ChildItem -LiteralPath $www -Filter '*.zip' -File |
       Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $zip) { throw "没在 $www 找到部署包 zip" }
$tmp = Join-Path $env:TEMP ('jz-unpack-' + (Get-Date -Format 'yyyyMMddHHmmss'))
Expand-Archive -LiteralPath $zip.FullName -DestinationPath $tmp -Force
$pkg = Get-ChildItem -LiteralPath $tmp -Directory |
       Where-Object { Test-Path (Join-Path $_.FullName 'release\index.html') } |
       Select-Object -First 1
if (-not $pkg) { throw 'zip 里找不到 release\index.html，包可能不完整' }
New-Item -ItemType Directory -Path $site -Force | Out-Null
Copy-Item -Path (Join-Path $pkg.FullName '*') -Destination $site -Recurse -Force
Write-Host "[1/4] 解压完成：$site" -ForegroundColor Green

# ── 1b) 双保险：万一 IIS 默认站点在跑，挡住源码目录与敏感后缀 ──
$guard = @'
<?xml version="1.0" encoding="utf-8"?>
<configuration><system.webServer><security><requestFiltering>
  <hiddenSegments>
    <add segment="server" /><add segment="src" /><add segment="scripts" /><add segment="docs" />
  </hiddenSegments>
  <fileExtensions>
    <remove fileExtension=".env" /><add fileExtension=".env" allowed="false" />
    <remove fileExtension=".db"  /><add fileExtension=".db"  allowed="false" />
    <remove fileExtension=".map" /><add fileExtension=".map" allowed="false" />
  </fileExtensions>
</requestFiltering></security></system.webServer></configuration>
'@
[IO.File]::WriteAllText((Join-Path $site 'web.config'), $guard, [Text.UTF8Encoding]::new($false))

# ── 2) 生成 server\.env（UTF-8 无 BOM，路径用正斜杠）─────────
$server  = Join-Path $site 'server'
$envPath = Join-Path $server '.env'
# 键名用拼接写，避免长字符串在复制/传输过程中被改写
$uk = 'SUPER_' + 'ADMIN_' + 'USERNAME'
$pk = 'SUPER_' + 'ADMIN_' + 'PASSWORD'
$jwt = ''
if (Test-Path $envPath) {
    Copy-Item -LiteralPath $envPath -Destination ($envPath + '.backup-' + (Get-Date -Format 'yyyyMMddHHmmss')) -Force
    foreach ($line in (Get-Content -LiteralPath $envPath -Encoding UTF8)) {
        if ($line -match '^JWT_SECRET="?([^"]+)"?\s*$') { $jwt = $matches[1] }
    }
}
if ($jwt.Length -lt 32) {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RNGCryptoServiceProvider]::Create(); $rng.GetBytes($bytes); $rng.Dispose()
    $jwt = -join ($bytes | ForEach-Object { $_.ToString('x2') })
}
$admin = Read-Host '超管账号（手机号）'
$sec   = Read-Host '超管口令（不回显，12 位以上，不要带引号或 #）' -AsSecureString
$pw = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
$staticDir = $site.Replace('\','/') + '/release'
$envTxt = "NODE_ENV=production`r`n" +
          "DATABASE_URL=`"file:./dev.db`"`r`n" +
          "JWT_SECRET=`"$jwt`"`r`n" +
          "PORT=$Port`r`n" +
          "HOST=0.0.0.0`r`n" +
          "STATIC_DIR=`"$staticDir`"`r`n" +
          "$uk=`"$admin`"`r`n" +
          "$pk=`"$pw`"`r`n"
[IO.File]::WriteAllText($envPath, $envTxt, [Text.UTF8Encoding]::new($false))
Write-Host '[2/4] .env 已生成' -ForegroundColor Green

# ── 3) 装依赖 / 建库 / 灌数据（不能加 --omit=dev）────────────
Push-Location $server
try {
    # 关键：必须在 db push 之前判断。prisma db push 自己会创建空 dev.db，
    # 放到后面再判断会把首次部署误判成「已有数据库」，导致空库、没有超管、登录不了。
    $hadDb = Test-Path 'prisma\dev.db'
    & $npmExe.Source ci;                 if ($LASTEXITCODE -ne 0) { throw 'npm ci 失败' }
    & $npxExe.Source prisma generate;    if ($LASTEXITCODE -ne 0) { throw 'prisma generate 失败' }
    & $npxExe.Source prisma db push;     if ($LASTEXITCODE -ne 0) { throw 'prisma db push 失败' }
    if ($hadDb) {
        Write-Host '  已有数据库，跳过灌库'
    } else {
        & $npmExe.Source run db:seed;    if ($LASTEXITCODE -ne 0) { throw 'db:seed 失败' }
    }
} finally { Pop-Location }
Write-Host '[3/4] 数据库就绪' -ForegroundColor Green

# ── 4) 防火墙 + 启动 ─────────────────────────────────────────
try {
    New-NetFirewallRule -DisplayName 'JiazhouWenmai HTTP' -Direction Inbound -Protocol TCP `
        -LocalPort $Port -Action Allow -ErrorAction SilentlyContinue | Out-Null
} catch {}
Write-Host "[4/4] 启动 http://127.0.0.1:$Port/  （关掉这个窗口即停止）" -ForegroundColor Green
Write-Host '云服务器还要在控制台【安全组】放行同一端口；大陆节点开放 80/443 前须完成 ICP 备案。' -ForegroundColor Yellow
Write-Host '若装了 IIS 且 Default Web Site 在运行，请在 IIS 管理器停用它（本项目由 Node 直接发前端）。' -ForegroundColor Yellow
& $nodeExe.Source (Join-Path $server 'src\index.js')
