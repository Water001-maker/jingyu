# Install the paired painter under the current user's profile, independently of the desktop pet.
$ErrorActionPreference = 'Stop'
$homeDir = Join-Path $env:LOCALAPPDATA 'JingyuAtlas'
$runtime = Join-Path $homeDir 'runtime'
$keyFile = Join-Path $homeDir 'worker.key'
if (!(Test-Path -LiteralPath $keyFile)) {throw 'Pair an account before installing the drawing worker.'}
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
New-Item -Type Directory -Path $runtime -Force | Out-Null
foreach ($name in @('atlas-worker.mjs','platform.cjs','atlas-library.mjs','atlas-paint.mjs','painter.cjs','generation.cjs','atlas.mjs','stride.mjs','gait-fit.mjs','art/cat-guide.png')) {
    $target = Join-Path $runtime $name
    New-Item -Type Directory -Path (Split-Path -Parent $target) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $target -Force
}
foreach ($name in @('sharp','@img/colour','@img/sharp-win32-x64','detect-libc','semver')) {
    $parent = Split-Path -Parent (Join-Path $runtime "node_modules/$name")
    New-Item -Type Directory -Path $parent -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot "node_modules/$name") -Destination $parent -Recurse -Force
}
$main = Join-Path $runtime 'atlas-worker.mjs'
& $node --input-type=module -e "import {pathToFileURL} from 'node:url'; await import(pathToFileURL(process.argv[1]))" (Join-Path $runtime 'atlas-paint.mjs')
if($LASTEXITCODE) {throw 'Failed to load drawing runtime.'}
$startup = [Environment]::GetFolderPath('Startup')
$launcher = Join-Path $startup 'Jingyu Atlas Worker.lnk'
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($launcher)
$link.TargetPath = $node
$link.Arguments = '"' + $main + '"'
$link.WorkingDirectory = $runtime
$link.Description = 'Jingyu Atlas Worker - draws paired character sheets when profiles are saved'
$link.WindowStyle = 7
$link.Save()
$existing = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($main) }
if(!$existing){
    $p = Start-Process -FilePath $node -ArgumentList $link.Arguments -WindowStyle Hidden -WorkingDirectory $runtime -PassThru
    Start-Sleep -Seconds 2
    if($p.HasExited){throw 'Worker did not start.'}
    Write-Output "Drawing worker started ($($p.Id))"
}
Write-Output $launcher
