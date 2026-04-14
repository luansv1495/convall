param(
    [string]$OutDir = (Join-Path (Join-Path $PSScriptRoot "..") (Join-Path "build" "bin"))
)
$ErrorActionPreference = "Stop"
$ffmpegExe = Join-Path $OutDir "ffmpeg.exe"
if (Test-Path $ffmpegExe) {
    Write-Host "ffmpeg.exe already exists - skipping download."
    exit 0
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$zipUrl = "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip"
$zipFile = Join-Path $env:TEMP "ffmpeg-release-essentials.zip"
Write-Host "Downloading FFmpeg..."
Invoke-WebRequest -Uri $zipUrl -OutFile $zipFile -UseBasicParsing
Write-Host "Extracting ffmpeg.exe..."
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($zipFile)
try {
    $entry = $zip.Entries | Where-Object { $_.FullName -match "bin/ffmpeg\.exe$" } | Select-Object -First 1
    if (-not $entry) { throw "ffmpeg.exe not found inside zip" }
    $stream = $entry.Open()
    try {
        $fs = [System.IO.File]::Create($ffmpegExe)
        try { $stream.CopyTo($fs) } finally { $fs.Close() }
    }
    finally { $stream.Close() }
}
finally { $zip.Dispose() }
Remove-Item $zipFile -Force -ErrorAction SilentlyContinue
Write-Host "Done! Saved to $ffmpegExe"
