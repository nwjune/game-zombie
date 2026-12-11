@echo off
chcp 65001 > nul
cd /d "%~dp0"

echo ==================================================
echo   ZOMBIE GAME - SERVER LAUNCHER
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js가 설치되어 있지 않습니다.
  echo         https://nodejs.org/ 에서 LTS 버전을 설치한 뒤 다시 실행해 주세요.
  pause
  exit /b 1
)

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm.cmd 를 찾을 수 없습니다.
  echo         https://nodejs.org/ 에서 Node.js LTS 버전을 설치한 뒤 다시 실행해 주세요.
  pause
  exit /b 1
)

set "ZOMBIE_PID="
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /r /c:":3002 .*LISTENING"') do set "ZOMBIE_PID=%%P"
if defined ZOMBIE_PID (
  echo [!] 포트 3002 이 이미 사용 중입니다. ^(PID %ZOMBIE_PID%^)
  echo.
  choice /c YN /m "기존 서버를 종료하고 새로 시작할까요?"
  if errorlevel 2 (
    echo 기존 서버를 유지합니다.
    pause
    exit /b 0
  )
  taskkill /PID %ZOMBIE_PID% /T /F > nul
  timeout /t 1 /nobreak > nul
)

if not exist "node_modules" (
  echo [1/3] 최초 실행: 필요한 패키지를 설치합니다...
  call npm.cmd install
  if errorlevel 1 (
    echo [ERROR] 패키지 설치 실패. 인터넷 연결 및 npm.cmd 환경을 확인하세요.
    pause
    exit /b 1
  )
) else (
  echo [1/3] 기존 node_modules를 사용합니다.
)

if not exist "dist\index.html" (
  echo [2/3] dist 빌드가 없어 프로덕션 빌드를 실행합니다...
  call npm.cmd run build
  if errorlevel 1 (
    echo [ERROR] 빌드 실패. Node.js 및 npm.cmd 환경을 확인하세요.
    pause
    exit /b 1
  )
) else (
  echo [2/3] 기존 dist 빌드를 사용합니다. ^(코드 수정 시 npm.cmd run build 재실행^)
)

echo.
echo [3/3] 게임 서버^(포트 3002^)를 시작합니다...
echo * 모바일 데이터^(LTE/5G^) 접속이 필요하면 start-tunnel.bat 을 함께 실행하세요.
echo * 터미널에 출력되는 [HOST KEY]와 주소를 확인하세요.
echo.
call npx.cmd tsx server/index.ts
pause