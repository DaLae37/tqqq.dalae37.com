# 시스템 구성

Next.js 서버가 엔진의 읽기 전용 API를 호출하고, 브라우저가 TradingView 공식 위젯을 불러온다. 메리츠증권 Open API 호출, Super365 계좌 접근, 전략 판단·주문과 DB 기록은 [거래 엔진 (private)](https://github.com/DaLae37/tqqq.dalae37.com-engine)이 담당한다.

```mermaid
flowchart LR
  User["브라우저"] -->|HTTPS| Tunnel["Cloudflare Tunnel"]
  Tunnel -->|localhost:3000| Web["Next.js Dashboard"]
  Web -->|GET| Engine["엔진 읽기 API"]
  Web -->|조회 토큰| Secret["Secrets Manager"]
  User --> Widget["TradingView 공식 위젯"]
```

## 실행 경계

| 경계 | 책임 |
|---|---|
| Dashboard Task | `cloudflared`와 웹을 함께 실행한다. 웹 `/healthz`는 엔진 연결과 독립적으로 점검한다. |
| Engine Service | 메모리의 모드·마지막 평가, 조회 DB의 주문 이력·장부, 읽기 API 준비 상태를 각각 제공한다. |
| 서버 컴포넌트와 공개 BFF | 화면에 필요한 리소스만 읽는다. 준비 점검이 실패해도 상태·장부 등 다른 요청은 각자의 결과를 표시한다. [조회 계약](API_INTEGRATION.md) |
| 브라우저 | 공개 데이터만 렌더링한다. TradingView에는 종목·테마·기간 등 위젯 설정만 전달한다. [보안 경계](SECURITY.md) |

## 화면과 표시 규칙

App Router, strict TypeScript와 `@/*` 경로를 사용한다. `/dashboard/*`는 기존 경로 호환용으로 같은 화면 컴포넌트를 재사용한다. 엔진 상태 표시줄은 Dashboard와 Status에만 표시한다. 엔진을 조회하지 않는 Backtest, Engine, Market에는 수동 갱신과 60초 자동 갱신을 제공하지 않는다. 자동 갱신은 보이는 탭에서만 실행한다.

| 화면 요소 | 표시 규칙 |
|---|---|
| Engine · Status | `/engine`은 엔진 호출 없이 동작 원리와 흐름도를 표시한다. `/status`는 운영 상태와 최근 진단을 조회한다. 이전 `/health` 경로도 운영 상태를 표시한다. |
| Dashboard | 엔진 상태, 총 평가자산·평가손익·실현손익·총 매매손익 요약, QQQ 기준선, QQQ 일봉과 SMA200 미리보기, 최근 주문 5건 |
| Portfolio | Dashboard와 같은 네 가지 요약 지표와 종목별 평가 내역을 표시한다. SGOV 파킹 수량과 직접 보유 수량은 보유 종목 표에서 구분한다. |
| Market | QQQ, TQQQ, SPYM, [SGOV](https://www.tradingview.com/symbols/NYSE-SGOV/) 순으로 한 열에 배치한다. QQQ와 TQQQ 일봉에는 각 종목의 SMA200을 표시한다. 종목별 위젯·출처 링크·다시 불러오기를 유지하고, 계좌 평가에 위젯 시세를 사용하지 않는다. 전략 판단과 체결 정보는 위젯 밖에서 표시한다. |
| 전략 판단 | 엔진이 제공한 거래일·소수 정밀도를 유지한다. 매수는 빨간색, 매도는 파란색으로 표시하고 수식은 의미 단위로 줄바꿈한다. 모바일에서는 조건 카드를 세로로 배치한다. |
| 엔진 상태 | 연결 정상은 초록, `start`는 파랑, `pause`는 노랑, `stop`은 빨강을 사용한다. 상태마다 텍스트를 함께 표시한다. |
| 금액과 손익 | 공통 `ProfitLoss` 컴포넌트로 이익은 빨강과 +, 손실은 파랑과 −, 0·미제공은 중립색으로 표시한다. |

색상, 여백과 모바일 배치는 [globals.css](../../src/app/globals.css)에서 관리한다. 밝은 테마는 흰 바깥 배경·연회색 본문·흰 카드와 청보라 강조색, 어두운 테마는 차콜 배경을 사용한다. 색상 참고 사이트는 [세이브티커](https://www.saveticker.com/news)와 [네이버 증권](https://stock.naver.com/)이다. Noto Sans KR은 `next/font/local`로 제공하며 [폰트와 OFL](../../src/app/fonts/)을 함께 보관한다.

한글 완성형 2,350자와 영문·숫자·기호를 담은 WOFF2를 먼저 사용한다. 포함되지 않은 문자는 원본 TTF로 표시한다. 원본이나 포함 범위를 변경할 때만 별도 Python 환경에 `fonttools==4.60.2`와 `brotli==1.2.0`을 설치하고 저장소 루트에서 [`python3 scripts/subset-font.py`](../../scripts/subset-font.py)를 실행한다. 웹 빌드에는 저장소의 WOFF2를 사용한다.
