param([string]$ArtDir = (Join-Path $PSScriptRoot '..\..\..\work\whale-art'))

$ErrorActionPreference = 'Stop'
$ArtDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($ArtDir)
[void][System.IO.Directory]::CreateDirectory($ArtDir)

npm.cmd ci --prefix "$PSScriptRoot" --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'npm ci 失败' }

function Save-WhaleAsset([string]$Name, [long]$Size, [string]$Digest, [string]$Url) {
    $target = Join-Path $ArtDir $Name
    if ((Test-Path -LiteralPath $target -PathType Leaf) -and
        (Get-Item -LiteralPath $target).Length -eq $Size -and
        (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -eq $Digest) { return }

    $temp = "$target.$([guid]::NewGuid()).part"
    try {
        Write-Host "正在下载 $Name"
        curl.exe --fail --location --proto '=https' --retry 3 --output $temp $Url
        if ($LASTEXITCODE -ne 0) { throw "下载失败 $Name" }
        if ((Get-Item -LiteralPath $temp).Length -ne $Size -or
            (Get-FileHash -LiteralPath $temp -Algorithm SHA256).Hash -ne $Digest) {
            throw "文件大小或 SHA256 校验失败 $Name"
        }
        Move-Item -LiteralPath $temp -Destination $target -Force
    } finally {
        if (Test-Path -LiteralPath $temp -PathType Leaf) { Remove-Item -LiteralPath $temp }
    }
}

Save-WhaleAsset 'sd-vulkan.zip' 23999917 '8deed846e8ca3d3aff009f64bbde37b23719b9484e8fd091382640bfecce694a' `
    'https://github.com/leejet/stable-diffusion.cpp/releases/download/master-1352-400a530/sd-master-400a530-bin-win-vulkan-x64.zip'
Save-WhaleAsset 'DreamShaper8_LCM.safetensors' 2133804992 'a4f3e1526c5dc4fcbe342f5c410d83ae202c7a415fcefcbb92e0f93fcd0a87c3' `
    'https://huggingface.co/Lykon/DreamShaper/resolve/main/DreamShaper8_LCM.safetensors?download=true'
Save-WhaleAsset 'pixel.safetensors' 27216848 'b770d01002510180cd03b5f8c8199fdb41d924c51d4980fc86298d0e4cdf7953' `
    'https://huggingface.co/artificialguybr/pixelartredmond-1-5v-pixel-art-loras-for-sd-1-5/resolve/main/PixelArtRedmond15V-PixelArt-PIXARFK.safetensors?download=true'

$runtime = Join-Path $ArtDir 'runtime'
Expand-Archive -LiteralPath (Join-Path $ArtDir 'sd-vulkan.zip') -DestinationPath $runtime -Force
if (-not (Test-Path -LiteralPath (Join-Path $runtime 'sd-cli.exe') -PathType Leaf)) { throw '缺少 sd-cli.exe' }

Write-Host '请在 .sites-runtime/local-tide.json 中设置以下两项，保留其他配置并启用本地巡检。'
Write-Host (ConvertTo-Json -InputObject @{ enabled = $true; artDir = $ArtDir } -Compress)
Write-Host '在项目根目录重启 npm run dev。'
