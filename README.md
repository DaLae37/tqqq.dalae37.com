# 200TQQQ

메리츠증권 Open API와 Super365 계좌로 운용하는 TQQQ·SPYM·SGOV 자동매매 대시보드입니다. 엔진 상태, 전략 판단, 실제 주문과 보유 자산을 로그인 없이 확인할 수 있습니다. [대시보드 열기](https://tqqq.dalae37.com)

## 전략과 시세

[거래 엔진 (private)](https://github.com/DaLae37/tqqq.dalae37.com-engine)은 QQQ 정규장 종가와 200거래일 이동평균을 비교해 TQQQ를 매매합니다. 보유 중에는 추세에 따라 추가 입금액으로 TQQQ를 더 매수합니다. 분할 익절로 회수한 원금은 SPYM 적립에 쓰고, 파킹을 켜 두면 TQQQ 매수 대기 자금으로 SGOV를 매수할 수 있습니다. [매매 전략 1.5](docs/guides/STRATEGY.md)

Dashboard에서 QQQ 일봉과 SMA200을 보고, 엔진이 마지막으로 확인한 종가와 매수·매도 기준선을 확인합니다. Market에서는 QQQ, TQQQ, SPYM, SGOV 순으로 차트를 볼 수 있습니다. QQQ와 TQQQ 일봉에는 각 종목의 SMA200을 표시합니다. 시세와 거래량은 [TradingView 공식 위젯](https://www.tradingview.com/widget-docs/widgets/charts/advanced-chart/)이 제공합니다.

[Strategy](https://tqqq.dalae37.com/strategy)에서 매매 조건과 현재 보유분의 익절 단계를 확인합니다. [Backtest](https://tqqq.dalae37.com/backtest)에서는 전략 1.5와 TQQQ·QQQ·SPYM 장기 보유의 수익률과 최대 낙폭을 비교할 수 있습니다.

## 문서

엔진의 기술 스택과 주문 흐름은 Engine에서, 실행 모드와 시간외 주문 검증 여부, 주문 보류 사유는 Status에서 확인합니다. [엔진 소개](https://tqqq.dalae37.com/engine) · [운영 상태](https://tqqq.dalae37.com/status)

| 확인하려는 내용 | 문서 |
|---|---|
| 주문이 보류된 이유, 실제 체결과 손익을 확인하는 방법 | [대시보드 사용 안내](docs/guides/README.md) |
| 웹 이미지 교체, 터널과 엔진 연결 점검 | [대시보드 배포](docs/deployment/DEPLOYMENT.md) |
| GitHub Actions 설정과 ECS 배포 권한 | [Dashboard 자동 배포](docs/deployment/ECS_DEPLOYMENT.md) |
| 화면별 조회 계약, 구현 파일, 회귀 테스트 | [개발 레퍼런스](docs/reference/README.md) |
| 화면 구성, 색상, 금액과 수량 표시 기준 | [디자인 시스템](docs/agent/DESIGN.md) |

## 개발

Node.js 26.13.0, npm 11.20.0, Next.js 16.3.4, React 19.2.8, TypeScript 5.9를 사용합니다. Next.js 서버가 조회 응답을 Zod로 검증하고 금액은 decimal.js로 계산합니다. GitHub Actions에서 Docker 이미지를 빌드하며 웹은 엔진과 별도 ECS Fargate 서비스에서 실행합니다.

이 프로젝트는 OpenAI Codex를 활용하여 개발한 개인 프로젝트입니다. 메리츠증권과의 공식 제휴 관계는 없습니다.

## 라이선스

| 대상 | 라이선스 |
|---|---|
| 소스 코드 | [BSD 3-Clause](LICENSE) |
| 직접 작성한 사이트 소개와 전략 설명 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| TradingView 위젯과 시세 | TradingView 및 각 데이터 제공자의 이용 조건 |
| Noto Sans KR | [SIL Open Font License](src/app/fonts/OFL.txt) |
