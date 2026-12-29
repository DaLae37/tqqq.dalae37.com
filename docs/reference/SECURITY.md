# 공개 범위와 보안 경계

개인 포트폴리오의 엔진 상태, 전략 판단, 주문·체결·보유 자산과 검증된 운용 결과를 공개한다. 계좌 접근과 주문 실행 권한은 거래 엔진이 보유한다.

| 경로 | 노출 범위 |
|---|---|
| `/`, `/strategy`, `/backtest`, `/market`, `/trades/*`, `/portfolio`, `/engine`, `/status` | 로그인 없는 공개 화면. `/dashboard/*`는 기존 경로 호환용 |
| `/api/dashboard/*` | 허용 목록의 공개 GET. Zod 스키마의 필드만 반환 |
| `/healthz` | 웹 프로세스 상태와 서비스명 |
| 엔진 `/v1/*` | Next.js 서버에서 전용 Bearer 토큰으로 호출 |
| 엔진 `/health/live`, `/health/ready` | 내부 네트워크에서 비인증 GET. 조회 토큰을 읽지 못해도 생존 점검 가능 |

## 서버 요청

| 항목 | 계약 |
|---|---|
| 엔진 origin | `ENGINE_API_BASE_URL`의 hostname이 `ENGINE_API_ALLOWED_HOST`와 일치해야 한다. 사용자 정보·임의 경로·쿼리·fragment를 거부하고 redirect를 따르지 않는다. |
| 전송 | 기본 HTTPS와 인증서 검증. 사설 CA는 `NODE_EXTRA_CA_CERTS`로 지정한다. `vpc-http`는 명시한 사설 DNS 접미사·허용 hostname·TCP 8080에서만 허용한다. 개발 환경은 loopback HTTP를 허용한다. |
| 토큰 | Task Role로 Secrets Manager `AWSCURRENT` JSON의 `token`을 읽는다. 캐시 60초·동시 조회 병합, 만료 후 읽기 실패 시 차단, 엔진 401/403에서 캐시 무효화. 평문 `ENGINE_READ_API_TOKEN`은 개발용이다. |
| 요청 제한 | 엔진 GET 5초 타임아웃, 응답 최대 2,000,000바이트. 프로세스당 60초에 엔진 요청 120회, 공개 BFF 요청 60회. 여러 인스턴스의 공유 제한은 프록시에서 적용한다. |
| 캐시 | 동적 페이지와 BFF 응답에는 `no-store`를 사용한다. Cloudflare와 프록시에서도 데이터 응답을 캐시하지 않는다. |
| 진단 | `engine_read_failed` 로그에는 허용된 `resource`, `stage`, `code`와 선택적 `http_status`만 기록한다. DNS·연결 거부·타임아웃·Secret 권한·요청 제한·응답 스키마 오류를 구분한다. |

사설 HTTP에서는 Bearer 토큰과 응답이 평문으로 전송된다. 엔진 API는 VPC 내부로 한정하고 Dashboard 보안 그룹에서만 접근하도록 설정한다. Task Role의 전용 read Secret 권한과 Execution Role의 로그 전송·터널 토큰 주입 권한을 구분한다. 고객 관리형 KMS 키로 암호화한 Secret을 읽는 역할에는 해당 키 복호화 권한이 필요할 수 있다. Dashboard에 DB·메리츠 자격 증명이나 자원 관리 권한을 부여하지 않는다. [배포 절차](../deployment/DEPLOYMENT.md)

## 브라우저와 로그

TradingView 위젯에는 공개 차트 설정만 전달한다. 원본 위젯과 종목별 출처 링크를 유지하고 엔진 데이터, 주문·체결 마커 또는 계좌 식별자를 전달하지 않는다. [보안 헤더 설정](../../next.config.ts)은 공식 스크립트와 프레임 주소를 지정한다. 사이트 자체의 프레임 삽입은 차단하고 `no-referrer`와 `nosniff`를 적용한다. 스크립트·스타일의 `unsafe-inline`은 Next.js hydration과 위젯 스타일에 사용한다.

엔진 URL·토큰, 메리츠 계좌번호, 원본 응답·예외·Secret 값은 브라우저, 애플리케이션 로그와 APM에서 제외한다. 입고 확인 시각을 추가할 때도 입고 영수증·이체 식별자는 제외한다. 허용 필드와 조회 실패 처리는 [조회 계약](API_INTEGRATION.md)을 따른다.

## 저장소와 빌드

공개 파일에는 [.env.example](../../.env.example)의 공란과 [배포 예시](../../deploy/ecs/)의 `REPLACE_*`를 사용한다. 실행 환경에 치환한 엔진 주소·ARN·자원 ID, 인증정보, DB 접속 정보와 운영 설정은 외부에서 관리한다. 테스트에서는 `tests/`의 합성 데이터를 사용하며 운영 화면에 대체값으로 제공하지 않는다.

[.gitignore](../../.gitignore)와 [.dockerignore](../../.dockerignore)는 로컬 배포 파일·자격 증명·DB 덤프 등을 제외한다. 공개 전에는 과거 커밋에 이미 기록된 값도 확인한다. 빌드한 클라이언트 자산은 [번들 검사](../../scripts/verify-client-bundle.mjs)로 점검한다.
