# 엔진 조회 계약

웹이 공개하는 필드는 [contracts.ts](../../src/lib/contracts.ts), 경로와 오류 처리는 [engine.ts](../../src/lib/server/engine.ts)가 정의한다. 응답에 추가된 필드는 웹 스키마에 등록한 뒤에만 전달된다. 엔진의 필드 의미와 원본 응답은 [읽기 전용 API v1 (private)](https://github.com/DaLae37/tqqq.dalae37.com-engine/blob/main/docs/reference/QUERY_API.md)을 따른다.

## 화면별 읽기 경로

| 화면 | 엔진 GET | 사용처 |
|---|---|---|
| Dashboard | `/v1/status`, `/v1/portfolio`, `/v1/orders?limit=5&offset=0` | 모드, 평가 기준선·주문 보류 여부, 자산·손익 요약, 최근 주문 5건 |
| Strategy | `/v1/status`, `/v1/portfolio`, `/v1/strategy-versions` | 마지막 판단 근거, 완충 폭, 사이클과 익절 단계 |
| Backtest | 없음 | 전략 1.5의 모의 거래와 장기 보유 결과. 시세와 계좌를 실시간으로 조회하지 않음 |
| Engine | 없음 | 기술 스택과 주문 흐름도. 엔진 연결 없이 표시 |
| Market | 없음 | 시세·거래량은 종목별 TradingView 공식 위젯에서 조회 |
| Trades | `/v1/orders`. 상세에서 주문을 찾으면 `/v1/order-events`, 연결 신호를 찾을 키가 있으면 `/v1/signals` 추가 | 주문, 상위 주문·연결 신호, 개별 체결·상태 변경 |
| Portfolio | `/v1/status`, `/v1/portfolio` | 자산·손익 요약, 보유 수량·평가손익, SPYM 적립·출금 대기 자금, SGOV 파킹 |
| Status | `/v1/status`, `/health/live`, `/health/ready` | 거래 캘린더, 거래 모듈과 HTTP 프로세스·읽기 API 준비 상태 |

- Dashboard는 `assessment.trend_reference`가 없고 QQQ 추세 신호가 있는 이전 응답에서만 `/v1/strategy-versions`를 추가로 조회해 SMA 기간을 확인한다.
- Dashboard는 `/v1/annual-pnl`을 호출하지 않는다. Portfolio에서 이전 엔진의 연도별 원화 손익을 조회할 때만 사용한다. 장부 미초기화, SGOV 지원 또는 `realized_pnl` 필드가 확인되면 생략한다.
- 공개 BFF는 `/api/dashboard/<resource>`를 사용한다. 화면에서 직접 사용하지 않는 `fills`, `open-orders`, `errors`도 페이지 조회를 지원한다. `live`와 `ready`는 엔진의 `/health/*`에 연결한다.
- `/api/dashboard/overview`는 전체 요약, `/api/dashboard/trades`는 주문·이벤트 묶음을 반환한다. 두 집계 경로는 쿼리 파라미터를 받지 않는다.
- 일반 경로는 `limit`(1~200, 기본 100), `offset`(0~100000, 기본 0)만 허용한다. `status`, `portfolio`, `annual-pnl`, `live`, `ready`는 엔진에 페이지 파라미터를 보내지 않는다.
- 각 조회는 독립적으로 `source`, `fetchedAt`, `data`, `error`를 갖는다. 설정 누락·조회 실패 시 `data=null`로 남긴다. 생존·준비 상태의 HTTP 503에 `{ok:false}`가 있으면 해당 점검의 실패를 표시한다.

## 전략 버전

Strategy의 설명과 100주·8주 예시는 [전략 명세 1.5](../guides/STRATEGY.md)를 따른다. Backtest는 [사전에 검증한 결과](../../src/components/strategy-backtest.tsx)를 표시한다. 운영 전략이 바뀌어도 백테스트는 자동으로 바뀌지 않는다. 예시와 백테스트 수치는 계좌 평가와 손익 합산에 사용하지 않는다.

| 구분 | 엔진 응답 | 표시 기준 |
|---|---|---|
| 설정 전략 | `/v1/status`의 `strategy_version` | 엔진이 로드한 설정. Status는 이 값만 표시한다. |
| 장부 전략 | `/v1/portfolio` 최상위 `strategy_version` | 활성 사이클이 없을 때의 적용 전략 |
| 사이클 전략 | `/v1/portfolio`의 `portfolio.cycle.strategy_version` | 활성 사이클이 있으면 이 버전을 우선한다. |

Dashboard, Strategy, Portfolio는 적용 전략을 표시한다. 설정 전략과 다르면 두 버전과 **전략 전환 대기**를 표시한다. 예를 들어 새 엔진이 pause 상태에서 1.5를 읽었더라도 장부가 1.4이면 1.4의 비율을 유지한다. 버전 차이로 엔진 상태나 주문 가능 여부를 바꾸지 않는다. 장부를 확인할 수 없으면 설정 전략만 표시하며 `unavailable`은 미제공으로 처리한다.

1. `/v1/strategy-versions`의 `items[].version`을 웹의 `strategy_version`으로 변환한다. 이 값과 `config_snapshot.version`이 모두 적용 전략과 일치해야 한다.
2. 장부의 활성 설정은 `deactivated_at === null`로 확인한다. 사이클에 `config_hash`가 있으면 서버에서 설정 해시도 대조한다. 장부와 버전이 다른 사이클에 한해 해시까지 일치하는 이전 스냅샷을 사용할 수 있다. 사이클 해시는 공개 포트폴리오 응답에 추가하지 않는다.
3. 조건을 만족하는 스냅샷이 정확히 한 건일 때만 `take_profit_enabled`, `steps`, `repeat_every`, `repeat_fraction`을 읽는다. 없거나 여러 건이면 익절 설정을 확인할 수 없다고 표시한다.
4. 사이클이 없으면 장부의 익절 설정만 표시한다. 보유 중에는 `entry_price`와 `remaining`을 표시하고, 단계 키를 Decimal로 비교한다. `0.1`, `0.10`, `0.100`은 같은 단계다. 기본 단계 이후에는 엔진이 기록한 단계 중 반복 간격과 일치하는 값만 추가한다.
5. `completed`는 완료, `unavailable`은 실행 불가, 나머지 중 `stage_fills`가 양수인 단계는 부분 체결, 그 외에는 대기다. 부분 체결 후의 목표 수량은 현재 잔량으로 다시 계산하지 않는다.

`/v1/orders`와 `/v1/signals`는 생성 당시의 `strategy_version`을 보존한다. `/v1/fills`와 `/v1/order-events`의 `trade_id`로 원주문을 확인한다. 현재 전략의 익절 비율로 과거 체결 수량을 환산하지 않는다.

## 마지막 평가와 주문 가능 여부

| 필드 | 화면 처리 |
|---|---|
| `mode`, `orders_enabled` | 각각 현재 실행 모드와 주문 활성화를 표시한다. `start`에서도 일부 모듈이 차단될 수 있다. |
| `extended_hours_verified` | 최상위 값이 `true`면 검증 완료, `false`면 미검증, null·누락·타입 오류는 확인 불가다. 시간외 지원 여부로 주문 허용·접수나 세션별 설정을 추정하지 않는다. |
| `assessment.session` | 마지막 평가 당시 미국 시장의 거래 세션이다. 웹 서버의 시각으로 세션을 계산하지 않는다. |
| `assessment.execution_wait_reason` | 마지막 평가의 주문 보류 사유. 허용된 엔진 코드만 한국어로 표시한다. 필드가 없는 구버전은 그대로 조회한다. |
| `assessment.status`, `assessment.requirements` | `setup_required` 관찰에서 확인할 항목을 제공하면 알려진 코드만 표시한다. 주문 대기의 원인을 다른 상태에서 추정하지 않는다. |
| `assessment.signals_persisted` | 보류 사유와 검증된 기준선이 있고 값이 `false`면 해당 평가의 참고 기준선임을 표시한다. `true`만으로 신호 수·주문 접수·체결 여부를 판정하지 않는다. |
| `modules`, `assessment.modules` | 최상위는 현재 상태, `assessment`는 마지막 평가 시점이다. Status는 현재 상태를 우선하고, 최상위에 `parking`이 없으면 `assessment.modules.parking`을 마지막 평가 기준으로 표시한다. |
| `health`, `api_health_checked_at`, `api_health_checked`, `consecutive_api_failures` | 거래 DB·스키마·메리츠 연결 및 메리츠 실제 점검 시각·여부·연속 실패 횟수. 첫 점검 전·점검 생략과 실패를 구분한다. |
| `last_check_at`, `last_evaluation_at` | 마지막 엔진 점검 후 120초가 지나면 ‘마지막 점검 후 2분 경과’를 표시한다. 점검 시각이 없거나 120초가 지난 경우 상단과 Status 상세의 신규 주문 가능 여부는 ‘확인 필요’다. 이 표시는 추가 조회 없이 갱신한다. 전략 평가와 웹 조회 시각을 각각 표시한다. |

모듈은 `idle`, `ready`, `blocked`, `error` 상태를 갖는다. Status에서 `reason`, `blocked_by`, 마지막 점검·성공 시각과 진단을 확인한다. `health_error_details`는 거래 연결 오류다. `last_worker_error_details`는 마지막 실패 기록으로만 표시한다. `/health/ready`는 읽기 API의 토큰·조회 DB·스키마 점검 결과다. 이 요청의 성공 여부로 다른 조회를 차단하지 않는다.

- `execution_wait_reason`의 `extended_hours_support_unverified`, `external_reconciliation_pending`, `order_capacity_unverified`는 각각 시간외 지원 확인, 외부 거래와 계좌 잔고 대조, 주문 가능 수량 확인 대기다.
- `assessment.modules.decision`이 `error`일 때 해당 모듈의 `last_error_details`로 종가 확인 보류를 설명한다. `stage`는 확인 단계(`qqq_regular_closes`, `tqqq_regular_close`), `code`는 자료 부족(`market_history_incomplete`) 또는 종가 불일치(`daily_close_mismatch`)다. 이 진단으로 엔진 모드나 주문 활성화 값을 바꾸지 않는다.

## 거래 캘린더

[Status의 거래 캘린더](../../src/components/trading-calendar.tsx)는 기존 `GET /v1/status` 최상위의 `trading_calendar`만 사용한다. 별도 요청이나 폴링을 추가하지 않는다. 객체가 없으면 캘린더만 확인 불가로 표시하고, 일부 필드의 형식이 잘못되면 해당 값만 제외한다.

| 필드 | 화면 처리 |
|---|---|
| `status`, `source` | 현재 적용 상태와 출처(S3·내장 일정). 남은 일수나 갱신 결과로 상태를 재판정하지 않는다. |
| `as_of_day`, `valid_from`, `valid_until`, `next_trading_day` | 미국 동부 기준 날짜를 YYYY-MM-DD 그대로 표시한다. |
| `trading_days`, `days_remaining` | 전체 등록 거래일 수와 남은 달력 일수. 종료일의 0과 만료 후 음수를 보존한다. |
| `auto_update_enabled`, `update_status`, `last_update_at`, `last_update_success_at` | 자동 갱신 설정, 결과, 마지막 시도·성공 시각. `published`는 S3 게시 성공이며 `unchanged`도 갱신 성공에 포함된다. |
| `read_status`, `last_read_at`, `last_applied_at` | 마지막 S3 읽기 결과, 확인 시각과 적용 시각. 변경 없음·실패 시에도 이전 적용 시각이 남을 수 있다. |

UTC 시각은 기존 `time()`으로 KST로 변환한다. 자동 갱신 이력은 엔진 프로세스, 읽기 이력은 현재 거래 컨텍스트에 한정된다. 캘린더 경고는 실행 모드와 신규 주문 가능 여부를 바꾸지 않는다.

## SMA200 판단 근거

[판단값 선택](../../src/lib/strategy-reference.ts)은 `assessment.trend_reference`의 같은 평가 안에서만 아래 값을 읽는다.

| 필드 | 채택 조건 |
|---|---|
| `status`, `close_confirmed` | `ready`, `true` |
| `signal_symbol`, `trade_symbol` | `QQQ`, `TQQQ` |
| `sma_period`, `close_count` | 각각 200 |
| `source_day`, `evaluated_at` | 미국 거래일(YYYY-MM-DD), 시간대를 포함한 평가 시각 |
| `close`, `sma_value` | 양수 Decimal 문자열 |
| `buy_buffer`, `sell_buffer`, `buy_threshold`, `sell_threshold` | 해당 평가의 완충 폭과 기준선이 모두 있어야 사용 |

1. 검증된 평가에서는 QQQ 종가·SMA·양쪽 기준선을 그대로 표시한다. `unavailable`이나 불완전한 스냅샷은 미제공 처리한다.
2. 스냅샷이 없는 과거 응답은 `assessment.trend`에 있는 QQQ 신호 근거를 확인한다. 활성 전략 버전 일치, SMA 기간 200, 유효한 가격과 평가 시각이 필요하다. 신호 시점의 SMA와 그 신호의 완충 폭으로만 기준선을 표시한다.
3. 현재 완충 폭은 `assessment.trend_buffer`에서, 단계 설정은 활성 버전의 `config_snapshot`에서 읽는다. 버전 응답 `strategy_version_id`·`version`은 웹에서 `version_id`·`strategy_version`으로 변환한다.

## 장부와 손익

금액은 Decimal 문자열로 보존한다. 표시용 합계와 임계값은 decimal.js의 100자리 정밀도를 사용한다. 값이 없는 과거 응답은 미제공으로 표시한다.

| 값 | 출처 및 표시 기준 |
|---|---|
| 총 평가자산·예수금 | `daily_snapshots`에서 관측 시각 `at`이 있는 최신 항목을 고른다. `currency=USD`인 경우에만 표시하며 오래된 USD 관측으로 대체하지 않는다. |
| TQQQ 사이클 기준 단가 | `portfolio.cycle.entry_price`. 자동·외부 추가 매수 후에도 엔진이 갱신한 기준 단가와 `remaining`, `completed`, `unavailable`, `stage_fills`를 그대로 읽는다. |
| SPYM 입고 확인 | `portfolio.spym_transfer_confirmed_at`은 엔진이 마지막으로 입고를 확인해 장부에 반영한 시각이다. KST로 표시하고, 누락·null이면 시각을 생략한다. 입고 영수증과 내부 식별자는 공개 스키마에서 제외한다. |
| SPYM 적립 예산 | `portfolio.spym_lots`의 배정 잔액 합계. 사용 가능일 `available_day` 전 금액도 포함하므로 현재 매수 가능액과 구분한다. |
| 평가손익 | `holdings_valuation`과 장부의 TQQQ·SPYM·SGOV 수량을 대조한 뒤 각 `unrealized_pnl_usd`를 한 번씩 합산한다. 수량이 0으로 확인되면 평가금액과 손익은 0이다. 수량이 다르거나 보유분의 손익이 없으면 합계는 평가 대기다. |
| SPYM 출금 대기 자금 | `portfolio.withdrawal_cash`는 장부 잔액, `assessment.funding.withdrawal_cash`는 마지막 평가 시점의 금액이다. 예수금에 다시 더하지 않는다. 매도일 이후 미국 5거래일이 모두 지나면 엔진이 남은 금액을 `trading_cash`로 옮긴다. 웹은 전환 시각과 잔액을 추정하지 않는다. |
| SGOV 보유 수량 | `portfolio.sgov`는 전체, `parked_sgov`는 그중 파킹 수량이다. 직접 보유 수량은 두 값의 차이다. 파킹 수량이 없거나 전체보다 크면 구분하지 않는다. `assessment.funding.parked_sgov`는 마지막 평가 기준 수량이다. |
| SGOV 평가금액 | Portfolio의 보유 종목 표에 SGOV 전체 평가금액(`holdings_valuation.SGOV.market_value_usd`)을 표시한다. 직접 보유분이 섞이면 전체 평가금액 × 파킹 수량 ÷ 전체 수량을 센트 단위로 반올림해 ‘약’으로 표시한다. 예수금이나 `equity`에 더하지 않는다. |
| 실현손익 | `/v1/portfolio` 최상위의 `realized_pnl.amount_usd`. TQQQ·SPYM·SGOV의 확정 매도 손익 누계다. `portfolio.profit_cash`는 남은 익절 수익금이므로 사용하지 않는다. |
| 총 매매손익 | 평가손익과 실현손익의 USD 합계. 두 값이 모두 확인되고 `holdings_valuation.observed_at`과 `realized_pnl.as_of`가 일치할 때만 계산한다. 계좌 평가액에 더하지 않는다. |
| 이전 엔진의 연도별 실현손익 | `annual-pnl.items[].verified_broker_pnl_krw`와 미확정 건수 `pending_count`를 Portfolio의 별도 표에 표시한다. USD 카드에는 사용하지 않는다. |
| 자금별 잔액 | 기준·추정 예수금, 주문 가능 한도, `funding_debit`은 별개로 표시한다. SPYM 평균 매입 단가는 상태 응답의 `spym_holding.quantity`가 장부 수량과 일치하면 `average_price_usd`와 `observed_at`을 표시한다. 종목별 평가손익, RP·출금 가능액은 추정하지 않는다. |

## TQQQ 매매용 현금과 파킹

Dashboard는 `portfolio.deposit_cash`를 표시한다. 장부에 값이 없고 `assessment.funding.deposit_cash`가 있으면 마지막 평가 기준임을 표시한다. Portfolio에서는 장부의 `trading_cash`에 포함된 `deposit_cash`만 같은 줄에 표시한다. 두 시점의 잔액을 합치지 않는다.

- 엔진의 파킹 대상 금액은 `parking_ready_cash + sma_exit_cash + deposit_cash`다. 마지막 평가의 `assessment.funding.parking_cash + parking_wait_cash`는 해당 평가의 `trading_cash`와 같다. 웹은 세부 금액을 다시 계산하거나 평가자산에 더하지 않는다.
- 선택 금액은 음수가 아닌 십진 문자열만 받는다. 실제 0은 0 USD로 표시한다. 누락·null·형식 오류는 Dashboard에서 미제공으로 처리하고 Portfolio에서는 보조 문구를 생략한다.
- 날짜별 대기 내역 `parking_wait_by_day`, 입금 구분 번호 `deposit_sequence`, 미대사 체결 대금 `pending_buy_debit`은 공개 응답에서 제외한다. `profit_cash`와 `withdrawal_cash`는 기존 장부 값을 표시한다.

## 달러 실현손익 연동

`GET /v1/portfolio`의 `portfolio`, `daily_snapshots`와 같은 계층에서 `realized_pnl`을 읽는다. 엔진이 체결 내역과 대조한 메리츠증권의 USD 실현손익을 사용한다. 웹에서 수수료를 다시 차감하지 않는다.

| `realized_pnl` | 표시 기준 |
|---|---|
| `status=ready` | `currency="USD"`, `amount_usd`는 부호를 포함할 수 있는 10진 문자열, `as_of`는 대조가 끝난 잔고의 ISO 8601 시각이다. `"0"`도 유효하다. |
| `status=pending` | 집계 대기. 당일 체결이나 SGOV 잔고 반영을 기다리거나 장부를 다시 대조하는 중이다. `currency="USD"`, `amount_usd`와 `as_of`는 null이다. |
| `status=unavailable` | 확인 불가. 잔고나 과거 손익을 확인할 수 없거나 장부가 초기화되지 않은 경우다. 금액과 시각은 pending과 같다. |
| 필드 누락 | 실현손익과 총 매매손익에 미제공을 표시한다. |
| null, 다른 통화, 형식 오류 | 해당 손익만 확인 불가로 처리한다. 장부와 평가자산 조회는 유지한다. |

엔진은 `as_of`에 잔고 관측 시각을 소수 초까지 그대로 사용한다. UTC의 `Z`와 `+00:00`은 동일하게 처리한다. 시각이 다르면 각 손익은 별도로 표시하고 총 매매손익에는 기준 시각 불일치를 표시한다.

## SGOV 파킹 상태

`GET /v1/status` 최상위의 `sgov_parking_enabled`는 엔진이 시작할 때 읽은 설정이다. ‘SGOV 파킹 설정’ 배지는 Status 본문의 ‘신규 주문 가능 여부’ 아래에 표시한다. Dashboard와 Status의 공통 상태 표시줄에는 파킹 설정을 표시하지 않는다. SGOV 주문 보류 사유는 Status로 연결한다.

| 응답값 | 표시 |
|---|---|
| `true` | 활성 |
| `false` | 비활성 |
| `null`, 이전 엔진의 필드 누락, 잘못된 타입, 조회 실패 | 확인 불가 |

계약은 `boolean | null`이다. 문자열과 숫자를 변환하지 않으며 타입 오류는 이 필드만 미제공으로 처리한다. 버전이나 보유 수량으로 설정을 추정하지 않는다. 실행 모드, 주문 가능 여부, USD 전용 조건과 모듈 상태는 배지에 반영하지 않는다.

- `portfolio.sgov_cash_pending`은 체결 후 계좌 반영을 기다리는 방향이다. `BUY`는 수량·달러 잔고, `SELL`은 수량·달러 잔고·주문 가능 금액 확인을 기다린다. 부분 체결 후에도 값이 생길 수 있어 전량 체결로 간주하지 않는다.
- `modules.parking`은 현재 모듈 상태, `assessment.modules.parking`은 마지막 평가의 상태다. `modules.parking.reason`은 모듈의 보류 사유다. 호가 조회 오류가 발생해도 `mode`와 `orders_enabled`는 엔진 값을 유지한다.
- [보류 사유](../../src/lib/execution-wait.ts)는 `assessment.execution_wait_reason`을 우선한다. `sgov_liquidation_pending`은 TQQQ 매수 전 파킹 정리 대기, `sgov_balance_pending`은 잔고 확인 대기다. 후자만으로 매도 체결을 추정하지 않는다.
- `sgov_orderbook`은 양쪽 호가 조회, `sgov_parking`은 파킹 주문 처리 단계다. Status는 한국어 설명과 진단 코드를 함께 표시한다.
- 이전 엔진에서 SGOV 필드가 모두 생략되면 TQQQ·SPYM만 대조한다. 새 응답에서 SGOV 수량이나 평가값이 일부 누락되면 확인할 수 없는 값만 보류하고 추세 판단과 다른 모듈의 상태는 유지한다.

## 주문과 체결

- **TQQQ 추가 매수**. `TQQQ_ADD`는 추가 입금 잔액을 사용한 자동 매수다. `SMA_BUY`, `EXTERNAL_BUY`와 구분하며 기존 `cycle_id`를 유지한다. Dashboard 최근 주문과 Trades의 목록·상세에 표시한다.
- **시간외 주문**. `session`과 `order_type`은 주문별로 표시한다. 주문 생성 시각은 `created_at`을 한국과 미국 동부 시간으로 변환한다. `source_day`는 신호 거래일이다. 취소 요청이나 미확정 상태로 잔량 주문을 추정하지 않는다.
- **주문과 신호**. 주문 `REJECTED`와 연결 신호 `REVIEW_REQUIRED`를 별도로 표시한다. 주문의 `signal_key`를 우선하고 재시도 건의 `parent_id`는 앞선 주문일 수 있다. 조회한 신호의 상태가 확인될 때만 검토 필요로 표시한다.
- **주문 식별자**. 상세 URL의 ID를 먼저 정확히 일치하는 주문과 비교하고, 없을 때만 URL 인코딩을 한 번 해석한다. 외부 주문 ID의 `:`와 `%3A`를 지원한다.
- **체결**. `FILL`은 `trade_id`·`broker_execution_id`로 중복을 제거하고 개별 `fill_quantity`를 사용한다. 누적 체결량을 다시 합산하지 않는다. 거래 시각은 Asia/Seoul 또는 America/New_York로 표시한다. 기간 필터는 선택 시간대의 주문 생성일 기준이다.
- **외부 거래**. `EXTERNAL_BUY`·`EXTERNAL_SELL`은 같은 계좌의 확인된 외부 체결이다. `fee_source=CONFIGURED_RATE`면 외부 체결 비용을 설정으로 계산했음을 표시한다. `BROKER`는 증권사 비용 출처이며 구버전의 출처 생략을 허용한다.
- **외부 거래 시각**. `created_at`은 원장 기록 시각이며 기간 필터와 정렬에 사용한다. 외부 주문의 `ORDER_CREATED`는 첫 체결 시각을, `FILL`은 각 체결 시각을 `occurred_at`으로 받는다. 외부 거래의 연결 기록과 상태는 전략 신호와 구분한다.
- **SGOV 주문**. `SGOV_BUY`·`SGOV_SELL`은 파킹 매수·매도다. 같은 종목의 `EXTERNAL_BUY`·`EXTERNAL_SELL`은 외부 거래로 유지한다.
- **미확정 상태**. `UNKNOWN`은 결과 미확정, `CANCEL_PENDING`은 취소 요청 중, `CANCELLED`는 취소 완료다.

## 조회 범위

Dashboard의 최근 주문 5건을 제외한 주문·신호·이벤트·전략 버전 조회는 엔진 정렬 순서로 200건씩 최대 2,000건 읽는다. 주문 목록의 필터·정렬·페이지 이동과 거래 상세도 이 범위 안에서 동작한다. 각 이력의 조회 범위가 독립적이므로 주문이 있어도 해당 신호나 오래된 체결 이벤트가 빠질 수 있다. 오프셋 조회 중 발생한 변경을 한 시점으로 고정하는 커서, 전체 건수, 서버 필터와 주문 ID별 전용 조회는 현재 계약에 없다.

서버 인증, 전송 제한과 요청 횟수는 [보안 경계](SECURITY.md), 실제 접속 설정은 [배포 절차](../deployment/DEPLOYMENT.md)에 있다.
