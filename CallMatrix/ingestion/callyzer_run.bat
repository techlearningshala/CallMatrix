@echo off
chcp 65001 >nul
cd /d C:\CallMatrix\ingestion
C:\CallMatrix\ingestion\venv\Scripts\python.exe C:\CallMatrix\ingestion\callyzer_main.py >> C:\CallMatrix\logs\callyzer_sync.log 2>&1