# 트레센 공방 Cloudflare 배포 (uma-atelier.com)
# 커밋된 내용(HEAD)만 배포합니다. 커밋하지 않은 변경은 올라가지 않습니다.
#   powershell -ExecutionPolicy Bypass -File .\deploy.ps1           # 배포
#   powershell -ExecutionPolicy Bypass -File .\deploy.ps1 -DryRun   # 올리지 않고 점검만
param([switch]$DryRun)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$dirty = git status --porcelain
if ($dirty) { Write-Host "[주의] 커밋하지 않은 변경이 있습니다. 배포에는 마지막 커밋만 들어갑니다." -ForegroundColor Yellow }
$head = git log -1 --format='%h %s'
Write-Host "배포할 커밋: $head"

# 커밋된 파일로 배포 폴더 만들기 (.gitattributes의 export-ignore 파일은 제외)
$out = Join-Path $PSScriptRoot '.deploy'
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory $out | Out-Null
# (Windows tar는 한글 파일명을 풀지 못하므로 zip + .NET으로 풂)
$zip = Join-Path $env:TEMP 'uma-deploy.zip'
if (Test-Path $zip) { Remove-Item $zip }
# core.autocrlf=false: 저장소에 든 그대로(LF) 꺼냄 (Git for Windows 기본값 true면 CRLF로 바뀜)
git -c core.autocrlf=false archive --format=zip -o $zip HEAD
if ($LASTEXITCODE -ne 0) { throw "git archive 실패" }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [IO.Compression.ZipFile]::OpenRead($zip)
$expected = @($z.Entries | Where-Object { $_.Name }).Count
$z.Dispose()
[IO.Compression.ZipFile]::ExtractToDirectory($zip, $out)
Remove-Item $zip
$n = (Get-ChildItem -Recurse -File -Force $out).Count
if ($n -ne $expected) { throw "배포 폴더 파일 수($n)가 커밋의 파일 수($expected)와 다릅니다. 배포를 멈춥니다." }
Write-Host "배포 파일 $n 개"

$msg = "git $head"
if ($DryRun) { npx --yes wrangler@latest deploy --dry-run }
else { npx --yes wrangler@latest deploy --message $msg }
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
