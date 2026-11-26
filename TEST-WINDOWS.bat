@echo off
setlocal
cd /d "%~dp0apps-api"
node --test test/operations.test.mjs test/booking-messages.test.mjs || goto fail
call npm run build || goto fail
call npm run test:e2e || goto fail
node test/smoke.mjs || goto fail
cd ..\apps-web
call npm run build || goto fail
echo All checks passed.
exit /b 0
:fail
echo A check failed. Start both Zento services before the smoke test.
exit /b 1
