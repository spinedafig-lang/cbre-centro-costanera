@echo off
title CBRE - Edificio Centro Costanera (Local)
cd /d "%~dp0"

echo ========================================================
echo   CBRE - EDIFICIO CENTRO COSTANERA (100%% Local $0/mes)
echo ========================================================
echo.

if not exist "node_modules" (
  echo [1/3] Instalando dependencias por primera vez...
  call npm install
)

if not exist ".next\BUILD_ID" (
  echo [2/3] Compilando aplicacion de produccion...
  call npm run build
)

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
  for /f "tokens=1" %%b in ("%%a") do set LOCAL_IP=%%b
)

echo [3/3] Iniciando servidor local en puerto 3100...
echo.
echo   PC Local:      http://localhost:3100
if defined LOCAL_IP (
  echo   Celular Wi-Fi: http://%LOCAL_IP%:3100
)
echo.
echo   Cierra esta ventana para detener el sistema.
echo ========================================================

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3100"
call npm run start
pause
