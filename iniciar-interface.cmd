@echo off
rem Abre a interface grafica do Paracelso no navegador.
cd /d "%~dp0"
node src\servidor.js
if errorlevel 1 pause
