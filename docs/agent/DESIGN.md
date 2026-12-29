---
name: 200TQQQ
description: 메리츠증권 Open API와 Super365 계좌로 운용하는 TQQQ 자동매매 대시보드
colors:
  accent: "#4b4dcc"
  content-bg: "#f4f5f9"
  surface: "#ffffff"
  text: "#181e30"
  muted: "#566178"
  line: "#dfe3ec"
  trade-buy: "#c2154e"
  trade-sell: "#1d4ed8"
typography:
  title:
    fontFamily: "Noto Sans KR"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "-0.02em"
  title-mobile:
    fontFamily: "Noto Sans KR"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Noto Sans KR"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
  summary:
    fontFamily: "Noto Sans KR"
    fontSize: "1.625rem"
    fontWeight: 700
    lineHeight: 1.4
  reference:
    fontFamily: "Noto Sans KR"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.4
  ticker:
    fontFamily: "Noto Sans KR"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.4
  section:
    fontFamily: "Noto Sans KR"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.4
  subheading:
    fontFamily: "Noto Sans KR"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.4
  navigation:
    fontFamily: "Noto Sans KR"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.6
  detail:
    fontFamily: "Noto Sans KR"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.6
  caption:
    fontFamily: "Noto Sans KR"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  badge: "0.375rem"
  toggle: "1rem"
  control: "0.5rem"
  panel: "0.75rem"
spacing:
  gap: "1.25rem"
  panel: "1.25rem"
components:
  button:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0.5rem 0.75rem"
---

# 200TQQQ 화면 구성과 표시 기준

## Overview

Dashboard에서 엔진의 실행 모드와 신규 주문 가능 여부, 계좌 평가액과 손익을 먼저 확인한다. QQQ 확정 종가와 SMA200은 엔진의 마지막 판단 근거다. TradingView 차트는 시세를 확인할 때 사용한다.

전략 신호, 실제 주문과 개별 체결을 구분한다. 각 값이 어느 시점의 기록인지는 금액이나 상태와 같은 영역에 표시한다. [화면별 조회 계약](../reference/API_INTEGRATION.md) · [대시보드 사용 안내](../guides/README.md)

## Colors

[globals.css](../../src/app/globals.css)의 기본값은 밝은 테마다. 운영체제의 `prefers-color-scheme`에 따라 어두운 테마와 브라우저 기본 입력 요소의 색상을 함께 바꾼다.

| 용도 | 라이트 | 다크 |
|---|---|---|
| Header | `#ffffff` | `#171a22` |
| 본문 | `#f4f5f9` | `#101219` |
| 요약·표·차트 영역 | `#ffffff` | `#1a1e28` |
| 표 머리글·거래 캘린더 | `#f6f7fb` | `#212634` |
| 기본 글자 / 보조 설명 | `#181e30` / `#566178` | `#f1f3fa` / `#b1bacd` |
| 구분선 / 입력 테두리 | `#dfe3ec` / `#858fa5` | `#323848` / `#707c94` |
| 현재 메뉴·링크·키보드 포커스 | `#4b4dcc` | `#afb0ff` |
| 매수·이익 / 매도·손실 | `#c2154e` / `#1d4ed8` | `#ff8cab` / `#9cc2ff` |
| 연결 정상 / 실행·활성 | `#146443` / `#1d4ed8` | `#86efac` / `#9cc2ff` |
| 관찰·비활성 / 중지·오류 | `#854d0e` / `#b91c1c` | `#ffdc70` / `#fca5a5` |

매매 방향과 손익 부호는 색상과 함께 표시한다. 주문의 매매 방향이 `BUY`나 `SELL`로 확인되지 않으면 ‘확인 불가’를 기본 글자색으로 표시한다. 체결 완료는 청보라색, 부분 체결·취소 요청 중·미확정은 황색 계열, 주문 거절은 빨간색을 사용한다. 매도 주문도 체결 상태는 같은 규칙을 따른다.

## Typography

[layout.tsx](../../src/app/layout.tsx)에서 Noto Sans KR 가변 폰트를 로컬로 제공한다. 화면에서 자주 쓰는 문자는 WOFF2로 제공하고 나머지 문자는 원본 TTF로 표시한다. 문서 언어는 한국어다. 한글 본문 자간은 기본값을 유지하고 제목·항목명·안내 문구는 어절 단위로 줄을 바꾼다. 주문 ID처럼 공백이 없는 값은 영역 너비에 맞춰 줄을 바꾼다.

| 항목 | 기본 크기 | 표시 기준 |
|---|---|---|
| 화면 제목 | 28px | 620px 이하에서 24px, 행간 1.4 |
| 자산·손익 요약 | 26px | 화면 너비에 따라 22px, 20px, 18px 순으로 조정 |
| 영역 제목 / 하위 제목 | 18px / 16px | 굵기 700, 행간 1.4 |
| 주 메뉴 | 15px | 현재 화면은 굵기 700 |
| 본문 / 표 | 14px | 행간 1.6 / 1.5, 전략 설명은 1.75 |
| 보조 설명 / 출처·시각 | 13px / 12px | 숫자 폭 고정, KST·ET와 기준일 유지 |

## Layout

기본 간격은 4px 단위다. 관련 항목은 4~8px, 표의 셀은 기본 12px, 주요 영역 사이와 패널 안쪽은 20px를 사용한다. 본문 최대 너비는 1,376px다. Header, 본문과 Footer의 바깥선을 맞춘다.

| 화면 너비 | 배치 |
|---|---|
| 1,200px 초과 | 브랜드·주 메뉴·외부 링크를 한 줄에 배치 |
| 1,200px 이하 | 주 메뉴를 두 번째 줄로 이동. 1,184px 이하에서 캘린더를 2열로 배치 |
| 1,040px 이하 | Dashboard의 판단 근거와 차트, Strategy의 설명과 전략 상태를 세로로 배치 |
| 992px 이하 | 자산 요약 2열, 엔진 흐름도 세로 배치. 보유 종목·주문·체결·모듈 표는 행마다 항목명과 값을 함께 표시 |
| 928px 이하 | 백테스트 비교 차트를 세로로 배치하고 상태 설명을 값 아래에 표시 |
| 720px 이하 | 주 메뉴 4열 2행, 백테스트의 4열 이상 표는 항목명과 값을 묶어 표시 |
| 640px 이하 | 거래 캘린더 1열 |
| 620px 이하 | 매수·매도 조건을 세로로 배치. 본문 양쪽 여백 12px, 패널 안쪽 여백 16px |
| 380px 이하 | 패널 안쪽 여백 12px. 시작일과 종료일은 같은 줄에 배치 |

위 표의 화면 너비는 기본 글꼴 16px 기준이다. 브라우저에서 최소 글꼴을 키우면 같은 화면 너비에서도 메뉴가 더 넓어진다. Header는 루트 글꼴 크기와 숫자 0의 너비를 함께 기준으로 삼는다. 메뉴가 한 줄에 들어가지 않으면 줄을 바꾸고, Header 너비가 `max(18rem, 36ch)` 이하면 주 메뉴를 2열 4행으로 배치한다. 이때 외부 링크는 주 메뉴 아래로 옮긴다. 루트 글꼴이 24px이면 432px 이하에서 2열로 바뀐다.

## Elevation & Depth

본문과 패널은 배경색과 1px 테두리로 구분한다. 손익 요약은 한 영역 안에서 구분선을 사용한다. 긴 표는 머리글 배경과 행 구분선으로 읽는 위치를 표시한다.

## Shapes

패널 모서리는 12px, 버튼과 입력 요소는 8px, 상태 표시는 6px로 둥글게 처리한다. 자동 갱신 스위치의 양 끝은 반지름 16px로 둥글게 처리한다. 상태 표시의 점은 텍스트와 같은 색을 사용한다.

## Components

### 금액과 수량

- [금액 표기](../../src/lib/format.ts)는 원본 십진 문자열을 사용한다. 정수부는 세 자리씩 구분하고 소수부 끝의 0만 생략한다. 실계좌는 금액 뒤에 USD 또는 KRW를 붙인다. 수량은 주 단위로 표시한다.
- [손익](../../src/components/profit-loss.tsx)은 이익에 +, 손실에 음수 부호를 붙인다. 0은 중립색으로 표시한다. 평가손익과 실현손익의 기준 시각이 다르면 총 매매손익에 기준 시각 불일치를 표시한다.
- [보유 종목](../../src/components/portfolio-panel.tsx)의 SGOV 수량 중 파킹과 직접 보유를 구분한다. 섞여 있는 경우 파킹분 평가금액은 ‘약’으로 표시한다. 실제 예수금과 추정 예수금도 각각 표시한다.

### 표와 거래 상세

종목·사유는 왼쪽, 금액·수량·수익률은 오른쪽에 맞춘다. 모바일에서는 한 주문 안에서 생성 시각과 주문 상태, 매매 방향, 주문 수량과 체결 수량, 평균 체결가와 상세 링크를 확인한다. 시간 기준을 변경하면 주문 생성일 필터와 표의 시각에 함께 적용한다.

720px 이하에서 보유 종목과 개별 체결은 표 머리글 순서대로 항목명을 왼쪽, 값을 오른쪽에 표시한다. 보유 종목의 종목 코드는 행의 제목으로 표시한다.

[거래 상세](../../src/components/dashboard-view.tsx)는 주문 상태, 연결 신호, 확인된 개별 체결과 주문 이벤트를 나눠 표시한다. 주문 생성 시각은 한국과 미국 동부 기준을 함께 표시하고 최종 변경·체결·이벤트 시각에는 KST를 표시한다.

외부 매수·매도는 ‘외부 거래’로 구분하고 원장 기록 시각과 실제 체결 시각을 나눠 표시한다. 연결 기록은 사유를 먼저 표시하고 식별자는 다음 줄에 둔다. 시작일이 종료일보다 늦으면 두 날짜 입력에 오류 안내를 연결하고 건수와 빈 목록은 표시하지 않는다.

브라우저 탭은 화면 이름으로 구분한다. 거래 상세 링크의 접근성 이름에는 종목, 매매 구분, 시각, 시간대와 목록 순서를 포함한다. 주문 ID는 탭 제목에 넣지 않는다.

### 차트와 전략

- [TradingView 공식 위젯](../../src/components/price-chart.tsx)은 Dashboard에서 QQQ 일봉과 SMA200만 표시한다. Market은 QQQ, TQQQ, SPYM, SGOV 순으로 한 열에 배치한다. QQQ와 TQQQ에만 각 종목의 SMA200을 표시한다.
- 종목별 출처 링크를 유지한다. 위젯을 불러온 뒤에도 링크와 출처 설명은 각 테마의 배경과 4.5:1 이상 대비되도록 한다. 로딩 중에는 진행 문구를 표시하고 실패하면 해당 종목만 다시 불러올 수 있다.
- Strategy는 전략 명세의 예시와 적용 전략의 익절 단계를 분리한다. 설정 전략과 적용 전략이 다르면 두 버전과 전환 대기를 표시한다.
- [Backtest](../../src/components/strategy-backtest.tsx)는 모의 투자 기간과 초기 투자금을 명시한다. 기존 달러 기호와 소수 자릿수를 유지한다. 최종 평가자산은 비교 대상 중 최댓값, 최대 낙폭은 100%를 기준으로 막대 길이를 표시한다.

### 실행 상태와 갱신

Dashboard와 Status에만 엔진 상태 표시줄을 둔다. 점검 시각을 받지 못했거나 마지막 점검 후 2분이 지나면 상단과 Status 상세의 신규 주문 가능 여부에 ‘확인 필요’를 표시한다. 탭에 돌아올 때도 경과 시간을 확인한다. Status는 마지막 평가의 보류 사유와 모듈별 현재 상태를 구분한다. 거래 캘린더의 날짜는 미국 동부 기준이고 게시·적용 시각은 KST다.

조회 중에는 새로고침 버튼을 비활성화한다. 미연결, 값 미제공, 평가·집계 대기, 조회 실패를 구분한다. 자동 갱신을 선택하면 화면이 보이는 동안 60초마다 조회한다. Backtest, Engine, Market에는 갱신 버튼을 두지 않는다.

키보드 포커스는 2px 외곽선으로 표시한다. 마우스가 있는 환경에서만 포인터를 올린 위치를 강조한다. 버튼을 누르거나 자동 갱신 설정을 바꿀 때만 160ms 동안 위치나 크기를 조정한다. 키보드 포커스가 표시되거나 동작 줄이기를 사용하면 즉시 반영한다.

## Do's and Don'ts

- 화면을 변경하면 미연결·기존 엔진·SGOV 지원 엔진에서 같은 항목을 대조한다. [브라우저 테스트](../../tests/e2e/)에서 라이트·다크 테마와 320px 화면을 함께 확인한다.
- 제공되지 않은 값은 0으로 채우지 않는다. 추세 신호로 주문 접수나 체결을 추정하지 않는다.
- 위젯 시세와 백테스트 수치를 계좌 평가에 사용하지 않는다. 조건식, 금액, 수량과 식별자는 말줄임표로 줄이지 않는다.
