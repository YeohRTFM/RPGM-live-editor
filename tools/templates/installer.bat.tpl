@echo off
rem GENERATED FILE - do not edit. Source: tools/templates/installer.bat.tpl (build: tools/build_installers.py)
setlocal
chcp 65001 >nul
title RPG Live Editor v@@VERSION@@ installer
set "BATFILE=%~f0"
echo ============================================================
echo   RPG Live Editor v@@VERSION@@ installer
echo ============================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:BATFILE,[Text.Encoding]::UTF8); iex $t.Substring($t.IndexOf('#PS_'+'BEGIN'))"
echo.
echo Press any key to close this window...
pause >nul
exit /b
#PS_BEGIN
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$pluginFile = 'RPGLiveEditor.js'
$entry      = '{"name": "RPGLiveEditor","status": true,"description": "Live editor","parameters": {}}'
$dir        = Split-Path -Parent $env:BATFILE
$pjs        = Join-Path $dir 'plugins.js'
$bak        = Join-Path $dir 'plugins.js.bak'
$plugDir    = Join-Path $dir 'plugins'
$target     = Join-Path $plugDir $pluginFile

function Ok($m)   { Write-Host "[OK] $m"     -ForegroundColor Green }
function Info($m) { Write-Host "[i]  $m"     -ForegroundColor Cyan }
function Warn($m) { Write-Host "[!]  $m"     -ForegroundColor Yellow }
function Fail($m) { Write-Host "[ERROR] $m" -ForegroundColor Red }

function Extract-Plugin {
    $lines = [IO.File]::ReadAllLines($env:BATFILE, [Text.Encoding]::UTF8)
    $b64 = ($lines | Where-Object { $_.StartsWith('#B64:') } | ForEach-Object { $_.Substring(5) }) -join ''
    [IO.File]::WriteAllBytes($target, [Convert]::FromBase64String($b64))
}

try {
    if (-not (Test-Path -LiteralPath $pjs)) {
        Fail "plugins.js not found in: $dir"
        Warn "Place this .bat file in the game's 'js' folder (next to plugins.js)."
        return
    }
    if (-not (Test-Path -LiteralPath $plugDir)) {
        Fail "The 'plugins' folder was not found in: $dir"
        return
    }

    $bytes  = [IO.File]::ReadAllBytes($pjs)
    $hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
    $txt    = [Text.Encoding]::UTF8.GetString($bytes)
    if ($hasBom) { $txt = $txt.Substring(1) }

    # Already installed?
    if ($txt -match '"name"\s*:\s*"RPGLiveEditor"') {
        Ok "The RPGLiveEditor addon is already present in plugins.js: nothing to do."
        if (-not (Test-Path -LiteralPath $target)) {
            Warn "However, $pluginFile was missing from js/plugins: it has been restored."
            Extract-Plugin
            Ok "$pluginFile copied to $plugDir"
        }
        return
    }

    $i = $txt.LastIndexOf(']')
    if ($i -lt 0) {
        Fail "Unexpected plugins.js format (no ']' found). No changes were made."
        return
    }

    # Backup (the original is never overwritten)
    if (Test-Path -LiteralPath $bak) {
        Warn "plugins.js.bak already exists: kept as is (original backup)."
    } else {
        Copy-Item -LiteralPath $pjs -Destination $bak
        Ok "Backup created: plugins.js.bak"
    }

    # Copy the plugin
    Extract-Plugin
    Ok "$pluginFile copied to $plugDir"

    # Insert the entry before the final ']'
    $nl     = if ($txt.Contains("`r`n")) { "`r`n" } else { "`n" }
    $before = $txt.Substring(0, $i).TrimEnd()
    $after  = $txt.Substring($i)
    $sep    = if ($before.EndsWith('[') -or $before.EndsWith(',')) { '' } else { ',' }
    $new    = $before + $sep + $nl + $entry + $nl + $after

    try {
        $enc = New-Object Text.UTF8Encoding($hasBom)
        [IO.File]::WriteAllText($pjs, $new, $enc)
        $check = [IO.File]::ReadAllText($pjs)
        if ($check -notmatch '"name"\s*:\s*"RPGLiveEditor"') { throw "Verification failed." }
    } catch {
        Copy-Item -LiteralPath $bak -Destination $pjs -Force
        throw "Could not write plugins.js, file restored from backup. ($($_.Exception.Message))"
    }

    Ok "Entry added to plugins.js"
    Write-Host ""
    Write-Host "Installation successful! Launch the game and press F6." -ForegroundColor Green
}
catch {
    Fail $_.Exception.Message
}
