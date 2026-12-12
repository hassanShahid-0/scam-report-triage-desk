@echo off
REM Runs lint, unit tests and the frontend build. The e2e test and Newman need the database (see README).
cd /d "%~dp0"
pushd backend
call npm run lint || goto :fail
call npm test || goto :fail
popd
pushd frontend
call npm run lint || goto :fail
call npm run build || goto :fail
popd
echo.
echo All checks passed.
pause
exit /b 0
:fail
popd
echo A check failed - see above.
pause
exit /b 1
