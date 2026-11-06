<#
.SYNOPSIS
    嘉州文脉 · Windows 服务器一键部署（站点目录 C:\inetpub\wwwroot）

.DESCRIPTION
    把桌面上的「嘉州文脉-公网部署包-*.zip」部署到本机 Windows 服务器。

    ★ 重要：之前那套 docs\部署清单-2核2G.md、nginx.conf.example、ecosystem.config.cjs
      全是 Linux 路线，在 Windows 上一句都用不了。本脚本是 Windows 专用替代方案。
      zip 包本身是跨平台的（前端 JS/CSS + 后端 JS + JSON 数据），照用即可，不用重新打包。

    两种模式：
      Node（默认）  后端 Node 直接托管前端静态文件并监听对外端口，注册为开机自启计划任务。
                     零 IIS 模块依赖、零反向代理，最省事，适合先把站点跑起来。
      IisProxy      IIS 站点发静态文件，/api 与 /uploads 经 ARR 反代到本机 8787 的 Node。
                     需要 URL Rewrite 2.1 + Application Request Routing 3.0；
                     好处是能用 IIS 绑定 HTTPS 证书、敏感路径返回真 404。

    脚本特性：
      - 幂等：可重复运行；只覆盖同名文件，绝不删除任何已有文件。
      - 已存在的 server\.env 会先备份，并沿用原 JWT_SECRET（避免所有登录态失效）。
      - 不会停止或改动任何已有的 IIS 站点；80 端口被占用时给提示而不是强抢。
      - 机器要解析的配置（.env / web.config / .cmd）写成 UTF-8 无 BOM 且内容纯 ASCII，
        避免中文版系统代码页 936 乱码、也避免 dotenv 读不到首行；纯展示的中文文本带 BOM。
      - 已按 Windows Server 2025 数据中心版 64 位中文版适配：IIS 默认未装、
        计划任务 SYSTEM 无控制台会话、node 绝对路径、VC++ 运行库、云安全组与备案提示。

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\deploy-windows.ps1
    powershell -ExecutionPolicy Bypass -File .\deploy-windows.ps1 -Port 8080
    powershell -ExecutionPolicy Bypass -File .\deploy-windows.ps1 -Mode IisProxy -Domain www.example.com
    powershell -ExecutionPolicy Bypass -File .\deploy-windows.ps1 -SkipSeed      # 已有数据库，只更新代码
#>
[CmdletBinding()]
param(
    [string]$PackageZip = '',
    [string]$SiteRoot = 'C:\inetpub\wwwroot\jiazhou-wenmai',
    [ValidateSet('Node', 'IisProxy')]
    [string]$Mode = 'Node',
    [int]$Port = 80,
    [string]$Domain = '',
    [string]$AdminUser = '13540920378',
    [switch]$SkipSeed,
    [switch]$SkipService
)

$ErrorActionPreference = 'Continue'
$TaskName = 'JiazhouWenmai'
$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$BackendPort = if ($Mode -eq 'IisProxy') { 8787 } else { $Port }

function Step([string]$msg) { Write-Host "`n===== $msg =====" -ForegroundColor Cyan }
function Good([string]$msg) { Write-Host "  [OK]   $msg" -ForegroundColor Green }
function Warn([string]$msg) { Write-Host "  [注意] $msg" -ForegroundColor Yellow }
function Die([string]$msg) {
    Write-Host "`n  [中止] $msg" -ForegroundColor Red
    exit 1
}
function Write-NoBom([string]$file, [string]$text) {
    [System.IO.File]::WriteAllText($file, $text, [System.Text.UTF8Encoding]::new($false))
}
# 纯展示用的中文文本：带 BOM，中文版 Windows 的记事本 / type 命令才不会乱码
function Write-Utf8Bom([string]$file, [string]$text) {
    [System.IO.File]::WriteAllText($file, $text, [System.Text.UTF8Encoding]::new($true))
}
function New-HexSecret {
    $buf = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RNGCryptoServiceProvider]::Create()
    $rng.GetBytes($buf)
    $rng.Dispose()
    return (-join ($buf | ForEach-Object { $_.ToString('x2') }))
}
function Run-Native([string]$desc, [string]$exe, [string[]]$exeArgs) {
    Write-Host "  -> $desc"
    & $exe @exeArgs 2>&1 | Out-Host
    if ($LASTEXITCODE -ne 0) { Die "$desc 失败（退出码 $LASTEXITCODE）。请向上翻看错误输出。" }
    Good $desc
}

# ─────────────────────────────────────────────────────────────
Step '0 / 前置检查'

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Die '请右键「以管理员身份运行」PowerShell 后重跑（注册开机任务 / 配 IIS / 放行防火墙都需要管理员）。'
}
Good '管理员权限 OK'

# 系统识别（Windows Server 2025 数据中心版 64 位中文版）
try {
    $osInfo = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
    Good "操作系统：$($osInfo.Caption) / $($osInfo.OSArchitecture)"
} catch {
    Good "操作系统：$([Environment]::OSVersion.VersionString)"
}
if ($env:PROCESSOR_ARCHITECTURE -ne 'AMD64') {
    Warn "当前进程架构 $env:PROCESSOR_ARCHITECTURE；本项目按 64 位 (x64) 验证，请用 64 位 Windows PowerShell 运行。"
} else {
    Good '64 位 (x64) 运行环境 OK'
}
Good "PowerShell $($PSVersionTable.PSVersion.ToString())（请用系统自带 Windows PowerShell 5.1，不要用 pwsh 7）"

$nodeExe = Get-Command node -ErrorAction SilentlyContinue
$npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $nodeExe -or -not $npmCmd) {
    Die '未找到 Node.js / npm。请先安装 Node.js 20 或 22 LTS 的 64 位 MSI（https://nodejs.org/zh-cn/download），装完重开 PowerShell 再跑本脚本。'
}
$nodeVer = (& node --version).Trim()
$nodeMajor = 0
if ($nodeVer -match '^v?(\d+)\.') { $nodeMajor = [int]$matches[1] }
if ($nodeMajor -lt 18) { Die "Node.js $nodeVer 版本过低（Prisma 6 至少需 18）。请装 20 或 22 LTS x64 后重跑。" }
Good "Node.js $nodeVer  ($($nodeExe.Source))"
if ($nodeMajor -lt 20) { Warn 'Node 18 可用但已过 LTS 主流支持期，正式环境建议换 20/22 LTS x64。' }
if ($nodeExe.Source -like "$env:USERPROFILE*") {
    Warn "Node 装在当前用户目录下（$($nodeExe.Source)），开机计划任务以 SYSTEM 运行时可能读不到。建议改装到 C:\Program Files\nodejs\。"
}

# Prisma 查询引擎在 Windows 上依赖 VC++ 2015-2022 运行库
if (-not (Test-Path -LiteralPath (Join-Path $env:windir 'System32\msvcp140.dll'))) {
    Warn '未检测到 VC++ 2015-2022 运行库 (msvcp140.dll)：请先装 Microsoft Visual C++ Redistributable 2015-2022 x64，否则 prisma generate / 启动会失败。'
} else {
    Good 'VC++ 运行库 OK（Prisma 引擎依赖）'
}

# Windows Server 2025 全新安装默认不带 IIS 角色，C:\inetpub\wwwroot 可能不存在
$iisRole = $null
try {
    Import-Module ServerManager -ErrorAction SilentlyContinue
    $iisRole = Get-WindowsFeature -Name Web-Server -ErrorAction SilentlyContinue
} catch { }
if ($iisRole) {
    if ($iisRole.InstallState -eq 'Installed') {
        Good 'IIS (Web-Server) 角色已安装 —— 80 端口可能被 Default Web Site 占用'
    } else {
        Good 'IIS (Web-Server) 角色未安装 —— Node 模式不需要 IIS，脚本会自行创建站点目录'
        if ($Mode -eq 'IisProxy') {
            Die 'IisProxy 模式需要 IIS。请先以管理员执行：Install-WindowsFeature -Name Web-Server -IncludeManagementTools，重开 PowerShell 再跑；或改用默认的 -Mode Node。'
        }
    }
} else {
    Warn '无法查询 IIS 角色（非 Server 版或模块不可用）；不影响 Node 模式'
}

# ─────────────────────────────────────────────────────────────
Step '1 / 定位部署包'

if (-not $PackageZip) {
    $candidate = Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*公网部署包*.zip' -File -ErrorAction SilentlyContinue |
                 Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $candidate) {
        Die "脚本所在目录没找到部署包 zip。请把 zip 和本脚本放一起，或用 -PackageZip 指定完整路径。"
    }
    $PackageZip = $candidate.FullName
}
if (-not (Test-Path -LiteralPath $PackageZip -PathType Leaf)) { Die "找不到文件：$PackageZip" }
Good "部署包：$PackageZip"

# ─────────────────────────────────────────────────────────────
Step '2 / 解压到临时目录（不删除任何东西）'

$tempDir = Join-Path $env:TEMP "jz-deploy-$Stamp"
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
try {
    Expand-Archive -LiteralPath $PackageZip -DestinationPath $tempDir -Force -ErrorAction Stop
} catch {
    Die "解压失败：$($_.Exception.Message)"
}
$pkgDir = Get-ChildItem -LiteralPath $tempDir -Directory | Where-Object {
    Test-Path -LiteralPath (Join-Path $_.FullName 'release\index.html')
} | Select-Object -First 1
if (-not $pkgDir) { Die '解压后没找到含 release\index.html 的部署包目录，zip 可能不完整。' }
$src = $pkgDir.FullName
Good "解压完成：$src"

foreach ($must in @('release\index.html', 'server\src\index.js', 'server\prisma\schema.prisma',
                    'server\prisma\seed.js', 'server\package.json', 'server\package-lock.json')) {
    if (-not (Test-Path -LiteralPath (Join-Path $src $must))) { Die "包内缺少关键文件：$must" }
}
if (-not (Get-ChildItem -LiteralPath (Join-Path $src 'src\data') -Filter '*.json' -File -ErrorAction SilentlyContinue)) {
    Die '包内缺少 src\data\*.json，首次灌库一定会失败。'
}
Good '包结构完整（含 seed 所需的文化数据）'

# ─────────────────────────────────────────────────────────────
Step '3 / 复制站点文件（覆盖式，不删除已有文件）'

New-Item -ItemType Directory -Path $SiteRoot -Force | Out-Null
Copy-Item -Path (Join-Path $src '*') -Destination $SiteRoot -Recurse -Force -ErrorAction Stop
$releaseDir = Join-Path $SiteRoot 'release'
$serverDir = Join-Path $SiteRoot 'server'
$envFile = Join-Path $serverDir '.env'
New-Item -ItemType Directory -Path (Join-Path $serverDir 'uploads') -Force | Out-Null
Good "站点目录：$SiteRoot"

# 代码保护红线：后端源码绝不能出现在 web 根里
foreach ($leak in @('server', 'src', 'scripts', 'docs')) {
    if (Test-Path -LiteralPath (Join-Path $releaseDir $leak)) {
        Die "release\ 里出现了 $leak\ —— 这会被公网直接读到源码，请检查部署包后重跑。"
    }
}
$currentJs = @(Get-ChildItem -LiteralPath (Join-Path $releaseDir 'assets') -Filter '*.js' -File -ErrorAction SilentlyContinue)
$html = Get-Content -LiteralPath (Join-Path $releaseDir 'index.html') -Raw
$referenced = [regex]::Matches($html, 'assets/[^"'']+\.js') | ForEach-Object { $_.Value }
foreach ($r in $referenced) {
    if (-not (Test-Path -LiteralPath (Join-Path $releaseDir $r.Replace('/', '\')))) {
        Die "index.html 引用的 $r 不存在，产物不完整。"
    }
}
Good "release\ 无源码泄漏；index.html 引用的 $($referenced.Count) 个 JS 齐全"
if ($currentJs.Count -gt $referenced.Count) {
    Warn "release\assets\ 里有 $($currentJs.Count) 个 JS，多于本次引用数。旧构建残留不会自动删除（按约定不代删），确认无用后请手动清理。"
}

# ─────────────────────────────────────────────────────────────
Step '4 / 端口占用检查'

if (-not $SkipService) {
    try {
        $listeners = @(Get-NetTCPConnection -LocalPort $BackendPort -State Listen -ErrorAction SilentlyContinue)
        if ($listeners.Count -gt 0) {
            $owners = @($listeners | ForEach-Object {
                (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName
            } | Where-Object { $_ })
            if ($owners -notcontains 'node') {
                Warn "端口 $BackendPort 已被占用（进程：$($owners -join ', ')）。"
                if ($Mode -eq 'Node' -and $BackendPort -eq 80) {
                    Warn '80 通常是 IIS「Default Web Site」占着。三种解法：'
                    Warn '  ① 重跑时改用 -Port 8080（最简单，访问地址带端口）；'
                    Warn '  ② 在 IIS 管理器里停用默认站点，把 80 让给 Node；'
                    Warn '  ③ 改用 -Mode IisProxy，让 IIS 继续占 80、Node 只监听 8787。'
                    Die '请先处理端口冲突再重跑，脚本不会自动停掉你已有的站点。'
                }
            } else {
                Good "端口 $BackendPort 已由本项目的 node 占用（重复运行）"
            }
        } else {
            Good "端口 $BackendPort 空闲"
        }
    } catch {
        Warn "端口检查跳过（$($_.Exception.Message)）"
    }
}

# ─────────────────────────────────────────────────────────────
Step '5 / 生成 server\.env'

$oldEnv = @{}
if (Test-Path -LiteralPath $envFile) {
    Copy-Item -LiteralPath $envFile -Destination "$envFile.backup-$Stamp" -Force
    foreach ($line in (Get-Content -LiteralPath $envFile -Encoding UTF8)) {
        if ($line -match '^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$') {
            $oldEnv[$matches[1]] = $matches[2].Trim().Trim('"')
        }
    }
    Warn "已有 .env 已备份为 .env.backup-$Stamp，并尽量沿用原值"
}

$jwt = $oldEnv['JWT_SECRET']
if (-not $jwt -or $jwt.Length -lt 32 -or $jwt -like '<*') {
    $jwt = New-HexSecret
    Good '已生成新的 64 位随机 JWT_SECRET'
} else {
    Good '沿用原 JWT_SECRET（已登录用户不会掉线）'
}

$adminPass = $oldEnv['SUPER_ADMIN_PASSWORD']
if (-not $adminPass -or $adminPass -like '<*') {
    if (-not $SkipSeed) {
        Write-Host '  首次灌库需要设置超级管理员口令（输入不回显）：' -ForegroundColor Yellow
        $sec = Read-Host '  超管口令' -AsSecureString
        $adminPass = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
            [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
    } else {
        $adminPass = ''
    }
}
if ($adminPass -and $adminPass -match '["#\r\n]') {
    Die '超管口令不能包含双引号或 # 号（会破坏 .env 解析），请换一个后重跑。'
}
if ($adminPass -and $adminPass.Length -lt 12) {
    Warn '超管口令短于 12 位，建议改强一些（登录后可在后台修改）。'
}

$staticForEnv = $releaseDir.Replace('\', '/')
$hostLine = if ($Mode -eq 'IisProxy') { "HOST=127.0.0.1`r`n" } else { "HOST=0.0.0.0`r`n" }
$envText = "# Generated by deploy-windows.ps1 at $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') - DO NOT COMMIT`r`n" +
           "NODE_ENV=production`r`n" +
           "DATABASE_URL=`"file:./dev.db`"`r`n" +
           "JWT_SECRET=`"$jwt`"`r`n" +
           "PORT=$BackendPort`r`n" +
           $hostLine +
           "STATIC_DIR=`"$staticForEnv`"`r`n" +
           "SUPER_ADMIN_USERNAME=`"$AdminUser`"`r`n" +
           "SUPER_ADMIN_PASSWORD=`"$adminPass`"`r`n"
Write-NoBom $envFile $envText
Good "已写入 $envFile"
Warn ".env 内含明文口令：请确认它不在 release\ 内，且不要发给别人"

# ─────────────────────────────────────────────────────────────
Step '6 / 安装后端依赖、建库、灌数据'

Push-Location $serverDir
try {
    # 必须在 db push 之前判断：prisma db push 会自己创建 dev.db（空表），
    # 若放到后面再 Test-Path，首次部署会被误判成「已有数据库」而跳过灌库 → 空库、没有超管、登录不了。
    $dbFile = Join-Path $serverDir 'prisma\dev.db'
    $dbExistedBeforePush = Test-Path -LiteralPath $dbFile

    Run-Native 'npm ci（全量安装，prisma CLI 是开发依赖，不能用 --omit=dev）' (Get-Command npm.cmd).Source @('ci')
    Run-Native 'npx prisma generate' (Get-Command npx.cmd).Source @('prisma', 'generate')
    Run-Native 'npx prisma db push' (Get-Command npx.cmd).Source @('prisma', 'db', 'push')

    if ($SkipSeed) {
        Warn '已按 -SkipSeed 跳过灌库'
    } elseif ($dbExistedBeforePush) {
        Warn "检测到已有数据库 $dbFile，跳过 db:seed（避免重复灌入）。确需重建请人工确认后手动执行。"
    } else {
        Run-Native 'npm run db:seed（灌入文化数据 + 唯一超管）' (Get-Command npm.cmd).Source @('run', 'db:seed')
    }
} finally {
    Pop-Location
}

# ─────────────────────────────────────────────────────────────
Step '7 / 生成守护脚本并注册开机自启'

$runCmd = Join-Path $SiteRoot 'run-server.cmd'
$nodeExePath = $nodeExe.Source
# 两处 Windows Server 专属坑：
#  1) 计划任务以 SYSTEM 运行，PATH 可能不含 Node 安装目录 -> 写绝对路径；
#  2) timeout 在无控制台/输入被重定向的计划任务里会立刻报
#     "Input redirection is not supported" 并退出，守护循环会变成疯狂重启刷日志
#     -> 改用 ping 本机做延时（不依赖 stdin，中文系统同样可用）。
#  文件内容保持纯 ASCII，避免中文版 cmd.exe 默认代码页 936 下乱码。
$cmdText = "@echo off`r`n" +
           "rem Jiazhou Wenmai watchdog - ASCII only, UTF-8 no BOM`r`n" +
           "cd /d `"%~dp0server`"`r`n" +
           ":loop`r`n" +
           "echo [%date% %time%] start >> `"%~dp0server.log`"`r`n" +
           "`"$nodeExePath`" src\index.js >> `"%~dp0server.log`" 2>&1`r`n" +
           "ping -n 6 127.0.0.1 >nul 2>&1`r`n" +
           "goto loop`r`n"
Write-NoBom $runCmd $cmdText
Good "已生成 $runCmd（node 用绝对路径；ping 延时 5 秒，兼容 SYSTEM 无控制台会话）"

if (-not $SkipService) {
    try {
        $action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c "' + $runCmd + '"')
        $trigger = New-ScheduledTaskTrigger -AtStartup
        # 中文版系统内置账户显示名可能本地化，优先用语言无关的 NT AUTHORITY\SYSTEM
        $principalObj = $null
        foreach ($acct in @('NT AUTHORITY\SYSTEM', 'SYSTEM')) {
            try {
                $principalObj = New-ScheduledTaskPrincipal -UserId $acct -LogonType ServiceAccount -RunLevel Highest -ErrorAction Stop
                break
            } catch { }
        }
        if (-not $principalObj) { Die '无法创建计划任务运行账户（SYSTEM），请检查本地安全策略，或改用 -SkipService 手动运行 run-server.cmd。' }
        try {
            $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
                -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) `
                -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
        } catch {
            $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
        }
        Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger `
            -Principal $principalObj -Settings $settings -Force -ErrorAction Stop | Out-Null
        Start-ScheduledTask -TaskName $TaskName -ErrorAction Stop
        Good "计划任务 $TaskName 已注册并启动（开机自动运行、崩溃自动重启）"
    } catch {
        Die "注册计划任务失败：$($_.Exception.Message)`n  可先手动运行 $runCmd 验证后端。"
    }
} else {
    Warn '已按 -SkipService 跳过服务注册；可手动运行 run-server.cmd'
}

# ─────────────────────────────────────────────────────────────
Step '8 / 防火墙放行'

if (-not $SkipService -and $Mode -eq 'Node') {
    try {
        $fw = Get-NetFirewallRule -DisplayName 'JiazhouWenmai HTTP' -ErrorAction SilentlyContinue
        if (-not $fw) {
            New-NetFirewallRule -DisplayName 'JiazhouWenmai HTTP' -Direction Inbound -Protocol TCP `
                -LocalPort $Port -Action Allow -ErrorAction Stop | Out-Null
            Good "已放行 TCP $Port"
        } else {
            Good '防火墙规则已存在'
        }
    } catch {
        Warn "防火墙规则未能自动添加：若外网访问不到，请手动放行 TCP $Port"
    }
    Warn '云服务器（腾讯云/阿里云等）还要在控制台「安全组」放行同一端口；本脚本只能改 Windows 防火墙。'
    Warn '大陆节点对外提供 80/443 服务前须完成 ICP 备案；备案期间不要绑定域名开放访问。'
}

# ─────────────────────────────────────────────────────────────
Step '9 / IIS 反向代理（仅 IisProxy 模式）'

if ($Mode -eq 'IisProxy') {
    $rewriteDll = Join-Path $env:windir 'System32\inetsrv\rewrite.dll'
    if (-not (Test-Path -LiteralPath $rewriteDll)) {
        Die '缺少 IIS URL Rewrite 模块。请先安装 URL Rewrite 2.1（https://www.iis.net/downloads/microsoft/url-rewrite）后重跑。'
    }
    Import-Module WebAdministration -ErrorAction SilentlyContinue
    if (-not (Get-Command Get-Website -ErrorAction SilentlyContinue)) {
        Die '未检测到 IIS 的 WebAdministration 模块。Windows Server 2025 全新安装默认不带 IIS，请先以管理员执行：Install-WindowsFeature -Name Web-Server -IncludeManagementTools，重开 PowerShell 再跑；或改用默认的 -Mode Node（无需 IIS）。'
    }
    Warn 'Server 2025 上 URL Rewrite 2.1 / ARR 3.0 需单独下载 MSI 安装（Web Platform Installer 已退役），装完还要在 IIS 管理器勾选「Enable proxy」。'
    try {
        Set-WebConfigurationProperty -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter 'system.webServer/proxy' `
            -Name 'enabled' -Value 'True' -ErrorAction Stop
    } catch {
        Die 'ARR 代理未启用或 Application Request Routing 未安装。请安装 ARR 3.0（https://www.iis.net/downloads/microsoft/application-request-routing）后在 IIS 管理器勾选「Enable proxy」，再重跑本脚本。'
    }
    Good 'URL Rewrite 与 ARR 代理已就绪'

    $webConfig = @'
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <rewrite>
      <rules>
        <rule name="JZ-BlockSensitive" stopProcessing="true">
          <match url="(^|/)\.|^server/|^src/|^scripts/|^docs/|\.(env|map|db|sql|log|bak|old|pem|key)$" />
          <action type="CustomResponse" statusCode="404" statusReason="Not Found" statusDescription="Not Found" />
        </rule>
        <rule name="JZ-ApiProxy" stopProcessing="true">
          <match url="^api/(.*)" />
          <action type="Rewrite" url="http://127.0.0.1:8787/api/{R:1}" />
        </rule>
        <rule name="JZ-UploadsProxy" stopProcessing="true">
          <match url="^uploads/(.*)" />
          <action type="Rewrite" url="http://127.0.0.1:8787/uploads/{R:1}" />
        </rule>
        <rule name="JZ-SpaFallback" stopProcessing="true">
          <match url=".*" />
          <conditions>
            <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
            <add input="{REQUEST_FILENAME}" matchType="IsDirectory" negate="true" />
          </conditions>
          <action type="Rewrite" url="/index.html" />
        </rule>
      </rules>
    </rewrite>
    <staticContent>
      <remove fileExtension=".svg" />
      <mimeMap fileExtension=".svg" mimeType="image/svg+xml" />
      <remove fileExtension=".woff2" />
      <mimeMap fileExtension=".woff2" mimeType="font/woff2" />
      <remove fileExtension=".json" />
      <mimeMap fileExtension=".json" mimeType="application/json" />
    </staticContent>
    <security>
      <requestFiltering>
        <hiddenSegments>
          <add segment="server" />
          <add segment="src" />
          <add segment="scripts" />
          <add segment="docs" />
        </hiddenSegments>
        <fileExtensions>
          <remove fileExtension=".env" />
          <add fileExtension=".env" allowed="false" />
          <remove fileExtension=".map" />
          <add fileExtension=".map" allowed="false" />
          <remove fileExtension=".db" />
          <add fileExtension=".db" allowed="false" />
        </fileExtensions>
      </requestFiltering>
    </security>
  </system.webServer>
</configuration>
'@
    Write-NoBom (Join-Path $releaseDir 'web.config') $webConfig
    Good 'release\web.config 已生成（敏感路径 404 / API 反代 / SPA 兜底）'

    try {
        $site = Get-Website -Name $TaskName -ErrorAction SilentlyContinue
        if ($site) {
            Set-ItemProperty "IIS:\Sites\$TaskName" -Name physicalPath -Value $releaseDir -ErrorAction Stop
            Good "已更新现有 IIS 站点 $TaskName 的物理路径"
        } else {
            $siteArgs = @{ Name = $TaskName; PhysicalPath = $releaseDir; Port = 80; Force = $true }
            if ($Domain) { $siteArgs.HostHeader = $Domain }
            New-Website @siteArgs -ErrorAction Stop | Out-Null
            Good "已创建 IIS 站点 $TaskName（物理路径仅指向 release\）"
        }
        $pool = (Get-Website -Name $TaskName).ApplicationPool
        Set-ItemProperty "IIS:\AppPools\$pool" -Name managedRuntimeVersion -Value '' -ErrorAction SilentlyContinue
        if (-not $Domain) {
            Warn '未指定 -Domain：若 80 上已有「Default Web Site」且同样无主机名，两个站点会冲突。请停用默认站点或在 IIS 里为本站点设置主机名。'
        }
    } catch {
        Die "配置 IIS 站点失败：$($_.Exception.Message)"
    }
} else {
    Good 'Node 一体化模式：跳过 IIS（不需要 URL Rewrite / ARR）'
}

# ─────────────────────────────────────────────────────────────
Step '10 / 自检'

if (-not $SkipService) {
    Start-Sleep -Seconds 5
    $base = "http://127.0.0.1:$BackendPort"
    $homeOk = $false
    try {
        $r = Invoke-WebRequest -UseBasicParsing "$base/" -TimeoutSec 15 -ErrorAction Stop
        $homeOk = ($r.StatusCode -eq 200 -and $r.Content -match '嘉州文脉|<div id="root"')
    } catch { }
    if ($homeOk) { Good "首页 $base/ 返回 200 且含站点内容" }
    else { Warn "首页暂未就绪，请查看 $SiteRoot\server.log；也可手动运行 $runCmd 看报错" }

    try {
        $u = Invoke-WebRequest -UseBasicParsing "$base/api/submissions" -TimeoutSec 10 -ErrorAction Stop
        Warn "/api/submissions 返回 $($u.StatusCode)，预期 401（未登录），请检查鉴权"
    } catch {
        $code = 0
        if ($_.Exception.Response) {
            try { $code = [int]$_.Exception.Response.StatusCode } catch { }
        }
        if ($code -eq 401) { Good '/api/submissions 未登录返回 401（鉴权正常）' }
        else { Warn "/api/submissions 返回 $code（连不上时为 0），预期 401" }
    }
}

$summary = @"
嘉州文脉 · Windows 部署结果  $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
────────────────────────────────────────────
模式          : $Mode
站点目录      : $SiteRoot
前端 web 根   : $releaseDir
后端监听      : http://127.0.0.1:$BackendPort
对外访问      : $(if ($Mode -eq 'IisProxy') { 'http://' + $(if ($Domain) { $Domain } else { '服务器IP' }) + '  (IIS 80)' } else { 'http://服务器IP' + $(if ($Port -ne 80) { ":$Port" } else { '' }) })
守护任务      : $TaskName（计划任务，开机自启）
日志          : $SiteRoot\server.log
配置文件      : $envFile

验收要点：
  1. 浏览器打开首页，登录 / 注册 / 投稿 / 研学圈各点一遍。
  2. server\ 与 src\ 不在 release\ 内，公网读不到源码与 .env。
  3. Node 模式下访问 /.env 会返回首页 HTML（200）而不是 404 —— 内容不是源码，物理位置也够不到；
     若验收严格要求 404，改用 -Mode IisProxy。
  4. HTTPS：Node 模式只能 HTTP，请在前面加 CDN/反代证书，或改用 IisProxy 由 IIS 绑定证书。

Windows Server 2025 数据中心版 64 位中文版 专属提醒：
  - 系统全新安装默认不带 IIS 角色；Node 模式无需 IIS，站点目录由脚本自行创建。
  - 守护脚本用 node 绝对路径 + ping 延时，兼容 SYSTEM 无控制台会话；请勿改回 timeout。
  - 云服务器需在控制台「安全组」放行端口；大陆节点 80/443 开放前须完成 ICP 备案。
  - 中文版请用系统自带 Windows PowerShell 5.1 运行脚本（不要用 pwsh 7）。

注意：上一轮审计指出的运行安全项（登录无限流、cors 全开、原始异常回传、JWT 无法吊销）仍未修，
      不阻塞上线，但公网环境建议尽快补。
"@
Write-Utf8Bom (Join-Path $SiteRoot '部署结果-Windows.txt') $summary

Step '完成'
Write-Host $summary -ForegroundColor White
Write-Host "`n接下来：浏览器打开上面的对外访问地址；若打不开，先看 $SiteRoot\server.log" -ForegroundColor Cyan
