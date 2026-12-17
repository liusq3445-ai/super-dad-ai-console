@echo off
REM Stop console BFF (default 8787) and real backend (default 8001).
REM Keep this file ASCII-only; Chinese messages are printed by scripts\stop-demo.mjs.

setlocal
chcp 65001 >nul
title Super Dad AI - Stop

cd /d "%~dp0"
node scripts\stop-demo.mjs %*
echo.
pause
