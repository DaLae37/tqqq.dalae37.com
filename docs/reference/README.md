# 개발 레퍼런스

기능별로 웹이 받는 데이터, 구현 파일과 회귀 테스트를 함께 확인한다. API를 바꿀 때는 엔진의 응답과 웹의 공개 필드 목록을 대조한다. [엔진 조회 API (private)](https://github.com/DaLae37/tqqq.dalae37.com-engine/blob/main/docs/reference/QUERY_API.md) · [웹 조회 계약](API_INTEGRATION.md)

## 변경 지점

구현 파일은 [src/](../../src/), 테스트는 [tests/](../../tests/) 기준이다.

| 변경 대상 | 계약 | 구현 파일 | 회귀 테스트 |
|---|---|---|---|
| 엔진 소개·운영 상태·마지막 점검 시각 | [엔진 구조 (private)](https://github.com/DaLae37/tqqq.dalae37.com-engine/blob/main/docs/reference/ARCHITECTURE.md) · [조회 계약](API_INTEGRATION.md) | `components/engine-guide.tsx`, `components/health-panel.tsx`, `components/engine-freshness.tsx`, `components/site-header.tsx` | `e2e/dashboard.spec.ts`, `e2e/engine.spec.ts`, `e2e/freshness.spec.ts` |
| 화면 경로·모바일 배치·글꼴·TradingView 위젯 | [시스템 구성](ARCHITECTURE.md) · [디자인 시스템](../agent/DESIGN.md) | `components/dashboard-view.tsx`, `components/price-chart.tsx`, `app/layout.tsx`, `app/globals.css` | `e2e/dashboard.spec.ts`, `e2e/font.spec.ts` |
| QQQ SMA200·평가 시점·주문 보류 사유 | [조회 계약](API_INTEGRATION.md) | `lib/strategy-reference.ts`, `lib/execution-wait.ts`, `components/strategy-reference.tsx`, `components/health-panel.tsx` | `strategy-reference.test.ts`, `e2e/engine.spec.ts` |
| 적용 전략·전환 대기·분할 익절 | [전략 버전](API_INTEGRATION.md#전략-버전) | `lib/strategy-reference.ts`, `lib/profit-steps.ts`, `components/strategy-version.tsx`, `components/strategy-panel.tsx` | `strategy-reference.test.ts`, `e2e/engine.spec.ts`, `e2e/sgov.spec.ts` |
| 익절 수량 예시·백테스트 | [매매 전략](../guides/STRATEGY.md) | `components/strategy-guide.tsx`, `components/strategy-backtest.tsx`, `lib/profit-steps.ts` | `strategy-reference.test.ts`, `e2e/dashboard.spec.ts` |
| 장부·입고 확인·거래 이력·신호와 주문 연결 | [조회 계약](API_INTEGRATION.md) | `lib/contracts.ts`, `lib/trades.ts`, `components/trade-table.tsx`, `components/portfolio-panel.tsx`, `components/dashboard-view.tsx` | `data.test.ts`, `e2e/engine.spec.ts`, `e2e/trades.spec.ts` |
| 서버 인증·엔진 장애·공개 응답 | [보안 경계](SECURITY.md) | `lib/server/engine.ts`, `lib/server/engine-token.ts`, `lib/contracts.ts`, `app/api/[scope]/[resource]/route.ts` | `adapter.test.ts`, `engine-token.test.ts`, `data.test.ts` |
| Fargate Task·터널·이미지 교체 | [배포 절차](../deployment/DEPLOYMENT.md) | [deploy/ecs/](../../deploy/ecs/), [검사 스크립트](../../scripts/validate-ecs.mjs), [Dockerfile](../../Dockerfile) | `deployment.test.ts`, [컨테이너 검사](../../.github/scripts/verify-container.sh) |

## 로컬 실행

저장소 루트에서 `.nvmrc`의 Node.js 버전과 `package.json`의 npm 버전을 사용한다.

```sh
npm ci --no-audit --no-fund
cp .env.example .env.local
npm run dev
```

기본 주소는 `http://127.0.0.1:3000`이다. 기본 설정 `DATA_ADAPTER=disabled`에서는 계좌 데이터가 미제공으로 표시되고 TradingView 위젯은 별도로 로드된다. 실제 연결값은 `.env.local`이나 실행 환경에 둔다.

## 검증

[웹 검증 워크플로](../../.github/workflows/verify-dashboard.yml)와 같은 순서로 실행한다. 브라우저 테스트는 앞 단계에서 생성한 standalone 빌드를 사용한다.

이전 엔진의 거래 상세와 점검 시각 테스트는 `engine-ui`에서 같은 테스트용 응답을 사용한다. 프로세스별 조회 제한을 유지하기 위해 `engine`과 별도 프로세스로 실행한다.

| 확인 대상 | 명령 | 확인 범위 |
|---|---|---|
| 타입·계약 | `npx next typegen` → `npm run typecheck` → `npm test` | 라우트 타입, 엔진 응답 검증·실패 처리, 금액과 시간대 |
| 운영 빌드 | `npm run build` | Next.js standalone 출력 |
| 브라우저 | `npx playwright install chromium` → `npm run test:e2e` | 미연결·이전 엔진·SGOV 엔진을 분리해 모바일/데스크톱, 조회 화면, 테마 검증. 실제 계좌·시세 대신 테스트용 응답 사용 |
| WebKit 추가 검증 | `npx playwright install chromium webkit` → `PLAYWRIGHT_WEBKIT=1 npm run test:e2e` | 로고와 주 메뉴의 키보드 포커스, 모바일 주 메뉴 너비와 터치 강조 범위·투명도, 로고·외부 링크의 터치 표시와 현재 메뉴를 다시 누를 때의 글자 대비, 터치로 화면 이동, Impeccable 메뉴 예제의 화면 너비별 상하 포커스 여백과 실제 화면의 일치 여부, 글꼴·자간 확대 및 복원 시 메뉴 배치, 화면 이동과 JavaScript 로드 전후의 본문 위치, 글꼴·자간·단어 간격 확대 및 복원 시 모바일·태블릿·데스크톱 거래 필터 배치와 높이, 긴 주문 상태명 선택 전후의 필터 너비와 시작일·종료일 배치, 날짜·시간 기준 및 기본 화살표, 거래 안내 문구와 데이터 출처의 좌우 여백, 2~4배 화면 배율에서 날짜 입력란 배치, 글꼴과 간격을 함께 키웠을 때 미국 동부 시간의 DST 표시와 복원 검증. Chromium에서는 최소 글꼴 18px·24px에서 주 메뉴와 거래 필터가 잘리지 않는지, 실제 사용 글꼴이 맞는지도 검사 |
| 클라이언트 번들 | `node scripts/verify-client-bundle.mjs` | 빌드된 클라이언트 자산에 서버 설정·테스트 비밀값 표식이 포함됐는지 검사 |
| 이미지 | `docker build -t tqqq-dashboard .` | Dockerfile의 타입 검사·단위 테스트·빌드. CI는 플랫폼별 아키텍처, 비루트 사용자와 웹 생존 응답도 검사 |

운영 환경의 DNS·IAM, Cloudflare 연결, 실제 엔진과 메리츠 계좌 응답은 배포 후 확인한다. [배포 후 확인](../deployment/DEPLOYMENT.md#배포-후-확인)
