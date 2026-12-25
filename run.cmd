@echo off
rem Dawn Company - build the game and host a match on this Windows PC.
rem Double-click it, or from a terminal:  run.cmd --timer 120
rem Anything after run.cmd goes straight to the server (see README.md).
setlocal
title Dawn Company
cd /d "%~dp0"
chcp 65001 >nul

echo.
echo    D A W N   C O M P A N Y
echo    first light. stand to.
echo.

if not exist package.json goto notunpacked
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit((a===20&&b>=19)||(a===22&&b>=12)||a>22?0:1)"
if errorlevel 1 goto oldnode

if exist node_modules\.bin\vite.cmd goto build
echo Drawing stores. The first time takes a minute or two...
call npm install --no-fund --no-audit
if errorlevel 1 goto noinstall

:build
echo Unrolling the map...
call node_modules\.bin\vite.cmd build --logLevel error
if errorlevel 1 goto nobuild

rem Windows turns phones away on a network marked Public. Say so; change nothing.
powershell -NoProfile -Command "if (Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq 'Public' -and $_.IPv4Connectivity -eq 'Internet' }) { exit 9 }" >nul 2>nul
if not errorlevel 9 goto serve
echo.
echo  ** Windows has this network marked PUBLIC, so phones may be blocked. **
echo     Settings - Network and internet - Ethernet - choose "Private network".
echo.

:serve
echo.
echo If Windows asks about Node.js and the firewall, tick PRIVATE networks and allow it.
echo Keep this window open while you play. Ctrl+C ends the game.
echo.
node --import tsx src\server\main.ts %*
echo.
echo The server has stopped.
goto end

:notunpacked
echo The game's files are not here. If you opened this from inside a ZIP,
echo right-click the ZIP, choose "Extract All", and run it from that folder.
goto end

:nonode
echo Node.js is missing. Install the LTS version from https://nodejs.org
echo then close this window and run this again.
goto end

:oldnode
echo This Node.js is too old. Install the LTS version from https://nodejs.org
echo then close this window and run this again.
goto end

:noinstall
echo The install failed. Check the internet connection and run this again.
goto end

:nobuild
echo The build failed. Delete the node_modules folder and run this again.
goto end

:end
echo.
pause
