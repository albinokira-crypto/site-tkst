@echo off
title Site TKST - Visualizacao Local
cd /d "%~dp0"
echo ========================================================
echo   SITE TKST - TRADICIONAL KARATE-DO SHOTOKAN TSUYOI
echo ========================================================
echo Iniciando servidor local em http://127.0.0.1:4173 ...
start "" http://127.0.0.1:4173/
python server-local.py 4173
pause
