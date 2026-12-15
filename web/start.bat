@echo off
title Keuangan Baju Band (server lokal)
cd /d "%~dp0"
set PHPEXE=php
where php >nul 2>nul || set PHPEXE=E:\laragon\bin\php\php-8.1.10-Win32-vs16-x64\php.exe
echo.
echo  Keuangan Baju Band berjalan di  http://localhost:8765
echo  Biarkan jendela ini terbuka selama dipakai. Tutup jendela ini untuk berhenti.
echo  Data tersimpan di folder web\data  (jangan dihapus; buat cadangan lewat menu Pengaturan).
echo.
start "" http://localhost:8765
"%PHPEXE%" -d extension=pdo_sqlite -d extension=sqlite3 -S 127.0.0.1:8765 -t public
pause
