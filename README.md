# 좀비 게임 (Classroom Party Game)

교실·단체 환경에서 전자칠판 전광판(`/board`), 교사 제어판(`/host`), 학생 스마트폰(`/play`) 3화면으로 진행하는 실시간 웹 멀티플레이 게임입니다.

## 1. 사전 준비 (다른 PC 최초 1회)

- **Node.js LTS** 설치: [https://nodejs.org/](https://nodejs.org/)
  - 설치 시 기본 옵션(`Add to PATH`) 그대로 진행하면 됩니다.

## 2. 실행 방법

1. 압축을 풀고 폴더로 이동합니다.
2. **`start-zombie.bat`** 을 더블클릭합니다.
   - 최초 실행 시 필요한 패키지 설치(`npm install`)와 프론트엔드 빌드(`dist/`)가 자동으로 진행됩니다.
   - 실행이 완료되면 터미널에 출력되는 **6자리 `[HOST KEY]`** 와 접속 주소를 확인합니다.
3. **(모바일 데이터 LTE/5G 또는 분리된 학교 Wi-Fi 접속 시)**
   - `start-zombie.bat` 창이 켜진 상태에서 **`start-tunnel.bat`** 을 추가로 더블클릭합니다.
   - `tools\cloudflared.exe`가 동봉되어 있으며, 없을 경우 자동으로 공식 바이너리를 내려받습니다.
   - 터널 주소(`https://*.trycloudflare.com`)가 발급되면 전광판의 QR코드가 외부 접속 주소로 자동 갱신됩니다.

## 3. 화면 주소

- `/` — 메인 안내 화면
- `/board` — 전자칠판 전광판 (QR코드, 타이머, 라운드 현황)
- `/host` — 교사 제어판 (터미널에 출력된 6자리 `HOST KEY` 입력)
- `/play` — 학생 스마트폰 참여 화면
