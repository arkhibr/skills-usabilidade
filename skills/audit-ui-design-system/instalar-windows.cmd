@echo off
rem Instalador da skill audit-ui-design-system para Windows. Duplo clique ou, no terminal: instalar-windows.cmd [-Verificar] [-SemCopiar]
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar-windows.ps1" %*
set CODIGO=%ERRORLEVEL%
echo.
if not "%CODIGO%"=="0" echo A instalacao nao terminou. Leia as linhas FALTA acima, corrija e rode de novo.
if "%~1"=="" pause
exit /b %CODIGO%
