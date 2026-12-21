# Dashboard 자동 배포

`main`에 푸시하거나 GitHub Actions에서 `main`을 수동 실행하면 검증된 이미지를 GHCR에 게시합니다. `ECS_DEPLOY_ENABLED`가 `true`이면 게시한 이미지로 기존 Dashboard ECS 서비스를 업데이트합니다. `v*.*.*` 태그는 이미지 게시까지 진행하고, PR은 검증만 수행합니다.

## GitHub 설정

저장소의 **Settings → Secrets and variables → Actions**에서 다음 값을 등록합니다.

| Repository secret | 등록할 값 |
| --- | --- |
| `ECS_DEPLOY_ROLE_ARN` | GitHub OIDC가 사용할 AWS 배포 역할의 ARN |
| `ECS_CLUSTER` | 기존 Dashboard ECS 클러스터 이름 |
| `ECS_SERVICE` | 해당 클러스터의 Dashboard 서비스 이름 |

| Repository variable | 등록할 값 |
| --- | --- |
| `AWS_REGION` (선택) | 기본값은 서울 `ap-northeast-2` |
| `ECS_DEPLOY_ENABLED` | 자동 배포를 사용할 때 `true`. `false`이거나 등록하지 않으면 GHCR 이미지 게시와 provenance attestation까지 진행합니다. |

GHCR 게시에는 기존 `GITHUB_TOKEN`을 사용합니다. 배포를 켠 상태에서 필수 Secret이 하나라도 비어 있으면 AWS 인증 전에 실패합니다.

### 기존 Variables를 이전할 때

1. 진행 중이거나 대기 중인 배포가 끝난 뒤 `ECS_DEPLOY_ENABLED`를 `false`로 등록합니다. 기존 워크플로는 이 값을 확인하지 않으므로 전환 중에는 다른 `main` 푸시와 이전 실행의 재시도를 피합니다.
2. `ECS_DEPLOY_ROLE_ARN`, `ECS_CLUSTER`, `ECS_SERVICE`의 기존 값을 같은 이름의 Secrets에 등록합니다. 기존 `ECS_SERVICE`가 비어 있었다면 `DASHBOARD_SERVICE` 값을 `ECS_SERVICE` Secret으로 옮깁니다. 두 값이 모두 있으면 기존에 우선 적용되던 `ECS_SERVICE`가 Dashboard 서비스인지 확인합니다.
3. 새 워크플로를 `main`에 반영합니다. 이미지 게시와 attestation이 성공하고 ECS 배포가 건너뛰어졌는지 확인합니다.
4. 이전한 세 Variables와 `DASHBOARD_SERVICE`를 다른 워크플로에서 사용하지 않는지 확인한 뒤 삭제합니다. `AWS_REGION`은 유지합니다.
5. `ECS_DEPLOY_ENABLED`를 `true`로 변경하고 최신 `main`에서 수동 실행합니다. 배포를 다시 끌 때는 `false`로 변경합니다. 이미 시작한 배포는 별도로 완료 여부를 확인합니다.

엔진과 배포 역할을 공유하면 Dashboard의 `ECS_DEPLOY_ROLE_ARN` Secret에는 공유 역할의 ARN을, `ECS_SERVICE` Secret에는 Dashboard 서비스 이름을 등록합니다. 기존 역할의 신뢰 정책에 Dashboard의 `main` subject를 추가하고 아래 Dashboard 배포 권한을 별도 인라인 정책으로 붙입니다. 두 저장소에서 이 역할을 맡으면 엔진과 Dashboard에 부여된 권한을 함께 사용할 수 있습니다.

## AWS 설정

**배포 역할의 신뢰 관계.** AWS IAM에 GitHub OIDC 공급자 `https://token.actions.githubusercontent.com`와 audience `sts.amazonaws.com`을 등록합니다. 배포 역할은 해당 공급자에 `sts:AssumeRoleWithWebIdentity`를 허용합니다.

- `token.actions.githubusercontent.com:aud`는 `StringEquals`로 `sts.amazonaws.com`에 제한합니다.
- `token.actions.githubusercontent.com:sub`는 이 저장소의 subject에 `:ref:refs/heads/main`이 붙는 경우만 `StringEquals`로 허용합니다. 이름 기반 subject는 `repo:DaLae37/tqqq.dalae37.com`이며, 불변 ID 형식은 `repo:DaLae37@<소유자 ID>/tqqq.dalae37.com@<저장소 ID>`입니다. 저장소에 적용된 형식을 사용합니다. [GitHub OIDC 설정](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)

**배포 역할의 권한**

| IAM Action | 대상과 조건 |
| --- | --- |
| `ecs:DescribeServices`, `ecs:UpdateService` | Dashboard 서비스 ARN |
| `ecs:DescribeTaskDefinition` | `Resource: "*"`. 이 조회는 리소스 단위 권한을 지원하지 않습니다. `aws:RequestedRegion`으로 배포 리전을 제한할 수 있습니다. |
| `ecs:RegisterTaskDefinition` | Dashboard 태스크 정의 패밀리의 모든 리비전(`task-definition/<family>:*`) |
| `ecs:TagResource` | 사용자 태그가 있는 경우 같은 패밀리에 허용하고 `ecs:CreateAction`을 `RegisterTaskDefinition`으로 제한 |
| `iam:PassRole` | 현재 Dashboard 태스크 정의의 Task Role과 Execution Role ARN에만 허용. `iam:PassedToService`는 `ecs-tasks.amazonaws.com` |

태그는 현재 태스크 정의에서 함께 조회합니다. 신규 리비전에 사용자 태그를 복사하며, AWS 예약 태그는 AWS가 관리합니다. [ECS IAM 권한표](https://docs.aws.amazon.com/service-authorization/latest/reference/list_ecs.html) · [태그 생성 권한](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/supported-iam-actions-tagging.html)

**이미지 Pull.** 현재 공개 GHCR 이미지는 레지스트리 자격 증명 없이 가져올 수 있습니다. Private으로 전환할 때는 패키지 읽기 권한이 있는 계정의 GitHub 사용자명과 `read:packages` 권한의 PAT(classic)를 AWS Secrets Manager에 `{"username":"…","password":"…"}` 형식으로 저장합니다. 이미지 공개 범위를 바꾸기 전에 `dashboard.repositoryCredentials.credentialsParameter`에 해당 Secret ARN을 지정한 리비전을 서비스에 적용합니다. 태스크 **Execution Role**에는 그 Secret의 `secretsmanager:GetSecretValue`와 고객 관리형 KMS 키 사용 시 해당 키의 `kms:Decrypt`를 허용합니다. [ECS 외부 레지스트리 인증](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/private-auth.html) · [GHCR 인증](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

## 배포 결과

일반 `main` 푸시의 배포 버전은 GHCR에 발행된 `sha-<전체 커밋 SHA>`입니다. Job 이름에서 버전을, 배포 성공 시 Summary에서 버전과 manifest digest를 확인합니다. AWS 계정 ID는 인증 단계에서 마스킹합니다. 서비스 이름, 태스크 정의 ARN, 배포 ID와 AWS CLI 오류 원문은 출력하지 않습니다. 상세 원인은 AWS 콘솔의 서비스 이벤트에서 확인합니다. 대기 중이거나 다시 실행한 `main` 커밋이 배포 시작 시점에 이미 교체되었으면 Summary에 건너뛴 이유를 표시합니다.

기존 ECS 롤링 배포 서비스와 `dashboard` 컨테이너가 대상입니다. `merge`가 발행한 멀티아키텍처 manifest digest로 `dashboard.image`만 교체합니다. 현재 서비스에 연결된 리비전에서 시작하므로 `cloudflared`, 역할, 네트워크 모드, 리소스 설정과 Secret 참조도 이어집니다. 같은 digest로 재실행하면 현재 배포 완료 여부만 확인합니다.

이 저장소의 ECS 배포는 한 번에 하나씩 실행합니다. 새 `main` 푸시는 진행 중인 배포가 끝날 때까지 기다립니다. 대기 중 여러 번 푸시하면 최신 대기 실행이 남습니다. [GitHub Actions 동시 실행 설정](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)

ECS에 이전 배포가 남아 있으면 안정화를 먼저 기다립니다. 새 배포는 최대 30분 동안 확인하며, 이번 배포 ID와 리비전이 `PRIMARY`와 `COMPLETED` 상태이고 실행 중인 태스크 수가 목표 수와 일치해야 성공입니다. 실패·롤백·교체 또는 대기 시간 초과는 실패로 기록합니다. 자동 롤백을 사용하려면 서비스의 기존 Deployment Circuit Breaker와 rollback 설정을 확인합니다. [ECS 배포 상태](https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_Deployment.html)
