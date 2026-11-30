@echo off
title SICHN Internship Application Portal - Server
echo ========================================================
echo   SINDH INSTITUTE OF CHILD HEALTH & NEONATOLOGY (SICHN)
echo   PGME Online Internship Application Portal
echo ========================================================
echo.
echo Starting Production Server on port 3000...
echo.

if exist node.cmd (
    call node.cmd server.js
) else (
    node server.js
)

pause
