@echo off
rem Arranca a Semente Universal com duplo clique: instala o que faltar, abre o navegador e liga o servidor.
chcp 65001 >nul
title Semente Universal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Falta o Node.js. Instala em https://nodejs.org e volta a tentar.
  pause
  exit /b 1
)
if not exist ".env" (
  echo Falta o ficheiro .env. Copia o .env.example para .env e preenche-o.
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo A instalar as dependencias, so da primeira vez...
  call npm install
  if errorlevel 1 ( pause & exit /b 1 )
)

rem Abre o telefone e o painel daqui a 4 segundos, quando o servidor ja estiver a responder
start "" /min cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:3000/simulador/ & start http://localhost:3000/admin/"

echo.
echo  Telefone: http://localhost:3000/simulador/
echo  Igreja:   http://localhost:3000/admin/
echo  Para parar: fecha esta janela.
echo.
node src/servidor.js
pause
