[CmdletBinding()]
param(
    [switch]$PrepareOnly,
    [switch]$RequireNginxTest,
    [string]$IdentityFile,
    [string]$KnownHostsFile
)

$ErrorActionPreference = 'Stop'
$server = 'Meng@139.180.153.97'
$publicUrl = 'http://139.180.153.97:81/'
$siteRoot = $PSScriptRoot
$dist = Join-Path $siteRoot 'dist'
New-Item -Path $dist -ItemType Directory -Force | Out-Null
$stage = Join-Path $dist ('deploy-' + [guid]::NewGuid().ToString('N'))
$publicFiles = Join-Path $stage 'site'
$verifier = Join-Path $siteRoot 'scripts/verify-site.mjs'
$publisher = Join-Path $siteRoot 'scripts/publish-vultr.sh'
$remoteStage = $null

function Assert-Exit {
    param([string]$Step, [int]$Code)
    if ($Code -ne 0) { throw "$Step failed (exit $Code)." }
}

Get-Command node -ErrorAction Stop | Out-Null
if (-not $PrepareOnly) {
    Get-Command ssh, scp -ErrorAction Stop | Out-Null
}
if (-not (Test-Path -LiteralPath $publisher -PathType Leaf)) {
    throw 'Missing scripts/publish-vultr.sh.'
}

$sshOptions = @('-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10')
if ($IdentityFile) {
    $sshOptions += @('-o', 'IdentitiesOnly=yes', '-i', (Resolve-Path -LiteralPath $IdentityFile).Path)
}
if ($KnownHostsFile) {
    $knownHosts = (Resolve-Path -LiteralPath $KnownHostsFile).Path.Replace('\', '/')
    $sshOptions += @('-o', ('UserKnownHostsFile="' + $knownHosts + '"'))
}

try {
    & node $verifier stage $siteRoot $publicFiles
    Assert-Exit 'Static site preparation' $LASTEXITCODE
    if ($PrepareOnly) {
        Write-Output "Ready to upload: $publicFiles"
        return
    }

    $remoteStage = (& ssh -p 22 @sshOptions $server 'mktemp -d /tmp/obsidian-threads.XXXXXXXX' | Out-String).Trim()
    Assert-Exit 'SSH staging' $LASTEXITCODE
    if ($remoteStage -cnotmatch '^/tmp/obsidian-threads\.[A-Za-z0-9]{8}$') {
        throw 'Unexpected SSH staging directory.'
    }

    # Use LF on the Linux helper even if Git checked it out with CRLF.
    $scriptText = [System.IO.File]::ReadAllText($publisher).Replace("`r`n", "`n")
    [System.IO.File]::WriteAllText((Join-Path $stage 'publish-vultr.sh'), $scriptText, [System.Text.UTF8Encoding]::new($false))
    Push-Location -LiteralPath $stage
    try {
        & scp -P 22 @sshOptions -r site publish-vultr.sh "${server}:${remoteStage}/"
        Assert-Exit 'SCP upload' $LASTEXITCODE
    } finally {
        Pop-Location
    }

    $nginxMode = if ($RequireNginxTest) { 'required' } else { 'best-effort' }
    & ssh -p 22 @sshOptions $server "bash '$remoteStage/publish-vultr.sh' '$remoteStage/site' '$nginxMode'"
    Assert-Exit 'Vultr publish' $LASTEXITCODE

    & node $verifier http $publicFiles $publicUrl
    Assert-Exit 'Public HTTP verification' $LASTEXITCODE
} finally {
    if ($remoteStage -cmatch '^/tmp/obsidian-threads\.[A-Za-z0-9]{8}$') {
        & ssh -p 22 @sshOptions $server "rm -rf -- '$remoteStage'"
        if ($LASTEXITCODE -ne 0) { Write-Warning "Could not remove the remote staging directory: $remoteStage" }
    }
    if (-not $PrepareOnly -and (Test-Path -LiteralPath $stage)) {
        $resolvedStage = (Resolve-Path -LiteralPath $stage).Path
        $resolvedDist = (Resolve-Path -LiteralPath $dist).Path
        if ([System.IO.Path]::GetDirectoryName($resolvedStage) -eq $resolvedDist -and
            [System.IO.Path]::GetFileName($resolvedStage) -match '^deploy-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolvedStage -Recurse -Force
        }
    }
}
