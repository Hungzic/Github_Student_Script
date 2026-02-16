@echo off
echo ==========================================
echo       Simple Application GHS Cleaner
echo ==========================================
echo.
echo WARNING: This script will delete:
echo  - user.json (Your login cookies)
echo  - payload.txt (Last submission data)
echo  - result.html (Last GitHub response)
echo  - node_modules (Dependencies)
echo  - data-sekolah.json (Overpass cache)
echo  - school-index.json (School rotation state)
echo  - hasil_generate/*.png (Generated ID cards)
echo.
echo This is recommended before zipping/sharing the project.
echo.
set /p confirm="Are you sure? (Y/N): "
if /i not "%confirm%"=="Y" goto :eof

echo.
echo [1/6] Removing sensitive files...
if exist user.json del user.json
if exist payload.txt del payload.txt
if exist payload.json del payload.json
if exist result.html del result.html

echo [2/6] Removing cache files...
if exist data-sekolah.json del data-sekolah.json
if exist school-index.json del school-index.json

echo [3/6] Removing logs...
if exist *.log del *.log
if exist npm-debug.log del npm-debug.log

echo [4/6] Removing generated ID cards...
if exist hasil_generate\*.png del hasil_generate\*.png

echo [5/6] Removing node_modules (may take a while)...
if exist node_modules rmdir /s /q node_modules

echo.
echo ==========================================
echo ✅ CLEANUP COMPLETE!
echo You can now safely ZIP this folder.
echo ==========================================
pause
