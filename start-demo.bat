@echo off
REM One-click launcher: real backend (if not running) + console BFF + browser.
REM Keep this file ASCII-only: cmd parses .bat by the active code page, and
REM Chinese text here gets split mid-byte and executed as commands.
REM Chinese messages are printed by scripts\start-demo.mjs.

setlocal
chcp 65001 >nul
title Super Dad AI - Console Demo

cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Please install Node.js 20+ first.
  pause
  exit /b 1
)

node scripts\start-demo.mjs %*
echo.
pause
