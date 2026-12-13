# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

SameGame web: 고전 퍼즐 SameGame(Kuniaki Moribe, 1985. Palm OS 클론들로 유명)의 브라우저 포팅. github.com/wall72/fruitsnine-web, summing-web 과 같은 인프라 위에 만들었다: 빌드 단계 없는 정적 HTML/CSS/바닐라 JS, `localStorage` 저장, 선택적 Google Apps Script(Sheets) 리더보드, 자체 백엔드 없음.

## 언어 지침

- 세션 응답은 모두 한글로 한다.
- 문서(README, CLAUDE.md 등)와 commit 메시지도 모두 한글로 작성한다. (UI 문구의 영어/한국어 이중 언어 정책은 별개로 유지)
- 코드 주석은 영어로 유지한다.

## 작업 방식

- 브랜치와 PR 을 만들지 않고 `main` 에 직접 커밋·푸시한다. (`main` 푸시 시 테스트 후 자동 배포되므로 푸시 전에 `npm test` 와 `npm run test:e2e` 를 통과시킬 것)

## 명령어

- 실행: `python3 -m http.server 8000` 후 `http://localhost:8000` 접속
- 단위 테스트: `npm test` (Node 내장 러너. `tests/logic.test.js` 는 `logic.js` 를, `tests/apps-script.test.js` 는 `server/apps-script/Code.gs` 의 순수 함수를 검증). 파일 하나만: `node --test tests/logic.test.js`
- E2E: `npm run test:e2e` (Playwright, 모바일 + 데스크톱 프로젝트, 포트 4173 정적 서버 자동 실행). 브라우저 설치는 `npx playwright install chromium`, 이미 설치된 것은 `PW_CHROMIUM_PATH=/경로/chromium` 으로 사용. 테스트 하나만: `npx playwright test -g "<제목>"`
- 배포: `main` 푸시 시 `.github/workflows/pages.yml` 이 단위·E2E 테스트 후 GitHub Pages 에 배포 (Pages 소스는 "GitHub Actions"). 저장소 변수 `LEADERBOARD_API_URL` 이 있으면 배포 시 `config.js` 에 주입
- 번들러 없음, 런타임 의존성 없음 (devDependency 는 `@playwright/test` 뿐). 의존성 추가 전에 사용자에게 확인

## 구조

- `logic.js` - 순수 게임 규칙 (보드 생성, 그룹 탐색, 제거·중력·열 이동, 점수, 힌트, 종료 판정, 저장 데이터 검증, 리더보드 정렬, 이름 정제). DOM/localStorage 사용 금지. 브라우저에서는 전역 `SameLogic`, Node 에서는 `module.exports`
- `game.js` - `RemoteLeaderboard`(Apps Script fetch), `LeaderboardManager`(로컬 + 서버 기록), `SameGame`(DOM 렌더링, 입력, 애니메이션, 저장, `I18N` 기반 다국어). 규칙은 `logic.js` 에 둘 것
- `config.js` - `window.SAMEGAME_CONFIG.leaderboardApiUrl`. 저장소에는 비워 둘 것 (포크가 우리 시트에 쓰지 못하게). `logic.js` 보다 먼저 로드. 테스트는 이 파일을 빈 URL 로 라우트
- 타일은 이미지 에셋 없이 CSS(`styles.css` 의 `.tile-0`~`.tile-4`)와 도형 문자(`game.js` 의 `TILE_GLYPHS`)로 그림. 색을 바꾸면 `icon.svg` 와 `manifest.webmanifest` 의 테마 색도 함께 맞출 것
- `server/apps-script/` - 리더보드 백엔드 (`Code.gs`, 배포 방법은 해당 README). 정적 사이트에는 배포하지 않음. API 를 바꾸면 `game.js` 의 `RemoteLeaderboard` 와 테스트도 함께 수정
- `sw.js`, `manifest.webmanifest`, `icon.svg` - PWA. 버전 단위 캐시 우선이므로 캐시 대상 파일을 바꾸면 `sw.js` 의 `CACHE` 를 올리고 `SHELL` 과 `pages.yml` 의 복사 목록도 함께 수정 (새 에셋은 양쪽 모두)
- `styles.css` - 반응형 스타일, 타일 애니메이션. `game.js` 의 `REMOVE_DELAY_MS` 는 CSS 의 duration 과 맞출 것

## 게임 규칙 (변경 시 `logic.js` 와 `tests/` 도 함께 수정)

- 보드 가로 9칸 x 세로 12칸, 시작 시 전부 랜덤 타일로 채움. 지울 그룹이 없는 보드가 나오면 다시 딜함
- 모드: 보통 = 4가지 색, 어려움 = 5가지 색 (`logic.js` 의 `MODES`)
- 상하좌우로 연결된 같은 색 타일 2개 이상의 그룹을 누르면 제거. 단일 타일 클릭은 무효. 데스크톱 호버/키보드 포커스 시 그룹 강조 (터치에서는 강조 없이 바로 제거)
- 제거 후 중력(위 타일 낙하) -> 빈 열 왼쪽 이동 순으로 정리
- 점수: 타일 n개 제거 시 (n-2)²점, 전부 비우면 +1000점 보너스 (`CLEAR_BONUS`). 2개 이상 그룹이 없으면 종료. 클리어 여부와 관계없이 종료한 게임은 모두 기록
- 되돌리기/힌트는 웹 추가 기능. 되돌리기는 직전 보드·점수·이동 횟수 스냅샷으로 복구 (스냅샷은 메모리에만 보관해 새로고침하면 초기화). 되돌리기·힌트는 각각 게임당 `ASSIST_LIMIT`(3)회로 제한하며 남은 횟수는 `currentGame` 의 `undoLeft`, `hintLeft` 로 저장 (없거나 유효하지 않으면 3). 힌트는 `logic.js` 의 `findHint` (가장 큰 그룹)이며 턴은 소모하지 않음 (이미 표시 중인 힌트를 다시 눌러도 횟수 차감 없음). 오디오 없음

## 저장 데이터 (`localStorage`)

- `currentGame`: `mode, board, score, moves, gameStatus, submitted, undoLeft, hintLeft, savedAt`. 유효하지 않으면 폐기하고 새 게임 시작. `submitted === false` 는 이름 입력을 기다리는 종료 게임
- `leaderboard`: `{name, mode, score, remaining, cleared, date, timestamp}`, 모드별 상위 20개, 점수 높은 순 -> 최신 순. 서버 사용 여부와 관계없이 항상 기록 (오프라인 폴백)
- `language` (`'en'`|`'ko'`, 기본 `'en'`), `playerName` (마지막에 쓴 이름)
- `config.js` 에 URL 이 있으면 서버 기록을 로컬 대신 표시 (10초 타임아웃 후 로컬 기록과 안내 문구). POST 는 CORS preflight 를 피하려고 `text/plain` 사용

## 코딩 컨벤션

- 4칸 들여쓰기, 작은따옴표, 세미콜론. 프레임워크 없이 바닐라 JS 만 사용
- UI 문구는 영어/한국어 이중 언어: `game.js` 의 `I18N` 에서 `en`, `ko` 양쪽에 키를 함께 추가. 정적 HTML 은 `data-i18n`, `data-i18n-placeholder`, `data-i18n-aria` 사용, 동적 문구는 `t(key, ...args)` 사용. 파일은 UTF-8 (BOM 없음)
