# 대시보드 배포

Dashboard와 `cloudflared`는 같은 ECS Fargate Task에서 실행합니다. 엔진은 같은 클러스터의 별도 Service에 둡니다. GitHub Actions는 웹 이미지를 검증해 GHCR에 게시합니다. ECS에는 검증한 이미지의 manifest digest를 지정합니다.

## 처음 배포할 때

1. [ECS 예시](../../deploy/ecs/)의 `task-definition.example.json`과 `service.example.json`을 같은 폴더에 각각 `task-definition.local.json`, `service.local.json`으로 복사합니다. `REPLACE_*`에는 운영 환경의 값을 넣습니다. 로컬 파일은 Git과 이미지 빌드에서 제외됩니다.
2. Dashboard Task Role에는 엔진 조회 토큰 Secret의 `GetSecretValue`를 허용합니다. Execution Role은 지정 로그 그룹 전송과 터널 토큰 주입을 담당합니다. 두 역할은 ECS Task 신뢰 정책을 사용합니다. [권한과 통신 범위](../reference/SECURITY.md)
3. 엔진 Task가 Cloud Map 서비스에 등록됐는지 확인합니다. Dashboard가 엔진의 사설 DNS를 조회할 수 있어야 합니다. 내부 HTTP를 사용하면 Dashboard 보안 그룹의 아웃바운드와 Engine 보안 그룹의 인바운드 양쪽에서 상대 보안 그룹에 대해 TCP 8080을 허용합니다.
4. Cloudflare의 원격 관리 터널에서 공개 호스트 `tqqq.dalae37.com`의 서비스 URL을 `http://localhost:3000`으로 지정합니다. 터널 컨테이너는 Dashboard의 `/healthz`가 성공한 뒤 시작합니다. 외부에서 Dashboard나 Engine의 포트를 열 필요는 없습니다.

| Task 설정 | 입력할 값 |
|---|---|
| `NODE_ENV`, `PORT`, `HOSTNAME` | `production`, `3000`, `0.0.0.0` |
| `AWS_REGION`, `DATA_ADAPTER` | Secret의 리전, 엔진 조회 시 `engine` |
| `ENGINE_API_BASE_URL`, `ENGINE_API_ALLOWED_HOST` | 엔진 origin과 해당 hostname |
| `ENGINE_API_TRANSPORT`, `ENGINE_PRIVATE_DNS_SUFFIX` | 기본 `tls`. 사설 HTTP를 선택하면 `vpc-http`와 허용할 사설 DNS 접미사 |
| `ENGINE_READ_API_TOKEN_SECRET_ARN` | `token` 필드를 가진 엔진 조회 전용 Secret의 ARN |
| `cloudflared`의 `TUNNEL_TOKEN` | `secrets[].valueFrom`으로 주입할 터널 토큰 Secret의 ARN. 문자열 토큰은 Secret 전체를, JSON이면 해당 키를 선택 |

템플릿은 Linux ARM64, `awsvpc`, 0.25 vCPU와 512 MiB를 사용합니다. 웹과 터널이 CPU·메모리를 공유합니다. `cloudflared`는 공식 공개 이미지를 사용하고, 버전을 고정할 때는 검증한 ARM64 태그나 digest를 지정합니다.

웹은 `node` 사용자로 standalone 서버를 실행합니다. 템플릿은 `initProcessEnabled`와 30초 종료 대기를 설정합니다. 터널도 필수 컨테이너이므로 터널 종료 시 ECS Service가 Task를 교체할 수 있습니다. 실제 교체 시에는 웹 종료와 새 터널 연결을 함께 확인합니다.

예시의 Dashboard Service는 Task 1개와 Dashboard용 Cloud Map 등록을 사용합니다. 터널만 사용하는 구성에서는 Dashboard용 등록을 생략할 수 있습니다. 이 경우 Service의 `serviceRegistries`와 오프라인 검사 스크립트의 등록 조건을 함께 조정합니다. 엔진용 Cloud Map 등록은 Dashboard가 엔진에 연결할 때 사용합니다.

## GitHub Actions로 배포할 때

[Dashboard 자동 배포](../../.github/ECS_DEPLOYMENT.md)에 따라 배포 역할과 대상은 Repository Secrets에 등록합니다. `ECS_DEPLOY_ENABLED`가 `true`이면 최신 `main`의 이미지를 기존 서비스에 배포합니다. `false`이거나 등록하지 않으면 GHCR 이미지 게시와 provenance attestation까지 진행합니다.

## 웹 이미지를 수동으로 교체할 때

저장소 루트에서 아래 명령을 실행합니다. `AWS_REGION`, `ECS_CLUSTER`, `ECS_SERVICE`는 배포할 환경의 값으로 설정합니다. Task 정의의 `dashboard.image`를 새 digest로 바꾸고 등록합니다.

```sh
aws ecs register-task-definition --region "$AWS_REGION" \
  --cli-input-json file://deploy/ecs/task-definition.local.json \
  --query 'taskDefinition.taskDefinitionArn' --output text
```

반환된 ARN(리비전 포함)을 `DASHBOARD_TASK_REVISION`에 설정하고 `service.local.json`의 `taskDefinition`에도 입력합니다. 예시의 오프라인 검사는 파일 구조와 치환값을 확인합니다.

```sh
node scripts/validate-ecs.mjs deploy/ecs/task-definition.local.json deploy/ecs/service.local.json "$ECS_CLUSTER"
```

기존 서비스는 새 리비전으로 교체합니다.

```sh
aws ecs update-service --region "$AWS_REGION" \
  --cluster "$ECS_CLUSTER" --service "$ECS_SERVICE" \
  --task-definition "$DASHBOARD_TASK_REVISION"
aws ecs wait services-stable --region "$AWS_REGION" \
  --cluster "$ECS_CLUSTER" --services "$ECS_SERVICE"
```

최초 배포에서는 `update-service` 대신 `aws ecs create-service --region "$AWS_REGION" --cli-input-json file://deploy/ecs/service.local.json`을 사용합니다. 예시는 롤링 배포(100/200)와 실패 시 자동 롤백을 켭니다. 교체 중에는 웹 Task가 잠시 2개가 될 수 있습니다. 수동 복구 시에는 동작을 확인한 이전 Dashboard 리비전을 지정합니다.

## 배포 후 확인

| 증상 | 확인할 곳 |
|---|---|
| 새 Task가 정상 상태에 도달하지 않음 | 이미지 아키텍처·digest, IAM 역할, 웹 `/healthz` 응답, 컨테이너 로그 |
| 웹은 정상인데 공개 호스트에 연결되지 않음 | Cloudflare의 호스트 경로, `TUNNEL_TOKEN` 형식, 터널 목적지로 나가는 TCP/UDP 7844, 이미지·로그·Secret·DNS 접근 경로 |
| 웹과 차트는 보이는데 엔진 데이터가 없음 | Status 화면의 엔진 생존·준비 상태, 엔진 사설 DNS 등록, 양쪽 보안 그룹, 조회 토큰 Secret의 권한과 `token` 필드 |
| 이전 조회 결과가 계속 보임 | 마지막 계좌 관측·평가 시각과 웹 갱신 시각을 구분하고, 프록시와 Cloudflare에서 데이터 응답에 `no-store`를 적용하는지 확인 |

웹 `/healthz`는 `{"status":"ok","service":"tqqq.dalae37.com"}`을 반환합니다. 공개 화면에서 계좌·거래 데이터와 미제공 항목도 따로 확인합니다. 운영 연결 확인에는 [Cloudflare 방화벽 조건](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-with-firewall/)과 [Fargate Task 네트워크](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-security-considerations.html)를 참고합니다.

## Compose와 Nginx를 사용할 때

[Compose 예시](../../deploy/compose.yaml)는 검증한 `DASHBOARD_IMAGE`, 외부 네트워크와 별도 `dashboard.env`를 사용합니다. [Nginx 예시](../../deploy/nginx/tqqq.dalae37.com.conf)의 upstream, resolver, 인증서 경로는 환경에 맞게 채웁니다. `envsubst`에는 치환할 환경변수만 지정해 `$host`, `$request_uri`, `$dashboard_upstream`을 보존합니다. `nginx -t` 실행 후 HTTPS, DNS 갱신, 요청 제한과 캐시 정책을 확인합니다.
