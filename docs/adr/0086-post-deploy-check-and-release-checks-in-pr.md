# 0086 — 배포 뒤 운영을 자동으로 재고, 릴리스 전용 검사를 PR에서 먼저 돌린다

- Status: Accepted
- Date: 2026-12-08
- Supersedes: 없음. [ADR 0081](0081-merge-is-release-without-migrations.md)의 자동 릴리스 뒤에 확인 단계를 더한다.
- 관련 작업: #349, [ADR 0081](0081-merge-is-release-without-migrations.md)(병합이 곧 릴리스), [ADR 0080](0080-release-reuses-same-tree-validation.md)

## Context

ADR 0081로 마이그레이션 없는 병합은 사람 손 없이 운영까지 간다. 남은 손일은 둘이다.

1. **반영 뒤 운영이 살아 있는지 사람이 열어 본다.** 공개 주소에는 지금 어느 커밋이 도는지 알려 주는 신호가 없다.
   health 경로(`/health/live`·`/health/ready`)는 ingress 밖이라 공개 주소에서 404다. 그래서 반영이 끝났는지도
   클러스터에 들어가 봐야 안다.
2. **릴리스 태그 빌드에서만 도는 검사가 병합 뒤에 터진다.** `pytest infra/tests`, Argo chart render와 product
   WorkflowTemplate 엄격 lint, 이미지 Trivy 스캔이 그렇다. 2026-10-07 v0.1.60·61이 연달아 이 단계에서 실패했다.
   병합이 곧 릴리스가 된 뒤로는 이 실패가 곧 "병합된 코드가 운영에 못 가는" 상태다.

## Decision

1. **서버는 모든 응답에 `x-eatbid-build: <BUILD_SHA>`를 붙인다.** request context 바로 뒤에 둔다. 그래서 404·401과
   raw auth 전송에도 붙는다. 커밋은 공개 저장소 이력과 이미지 label에 이미 있어 새로 드러내는 정보가 아니다.
2. **build.yml의 `verify-production` job이 promote 뒤에 돈다.** 판정은 `tools/agent-workflow/post-deploy-check.mjs`
   하나가 소유한다.
   - 공개 주소의 API 응답에 붙은 빌드 헤더가 릴리스 커밋이 될 때까지 1초마다 본다. 마감은 25분이다.
     더 새 릴리스가 먼저 반영됐으면(compare API의 `ahead`) 이 릴리스도 들어간 것으로 본다.
   - 그동안 화면 서버와 API 서버가 응답하지 않은 시간도 잰다(2026-12-31, #1573). 새 커밋을 본 뒤 2분 더 재고, 연달아 두 번 이상
     실패한 것만 끊김으로 센다. 기록만 하며 판정을 바꾸지 않는다. 부르는 경로는 DB를 쓰지 않고 캐시되지 않는 것으로 고르며
     `tools/agent-workflow/rollout-gaps.mjs`가 소유한다.
   - 반영되면 확인 목록을 잰다. `/login`은 200이어야 하고, `/`·`/work`는 `/login?next=`로 307이어야 하며,
     `/api/auth/get-session`은 200이어야 한다. 모두 3초 예산 안이어야 한다.
   - 확인 하나는 세 번 중 한 번이라도 맞으면 통과다. GitHub 미국 runner에서 집 회선까지 한 번 흔들린 것으로 사람을
     부르지 않으려는 것이다.
   - 마감까지 반영을 못 보면, 자동 릴리스(`workflow_dispatch`)는 실패로 본다. 사람이 태그한 릴리스(`push`)는 경고만
     남긴다. 마이그레이션 릴리스는 사람이 auto-sync를 끄고 동기화 시각을 고르므로 이 job이 기다릴 수 없다.
3. **알림은 issue 하나와 빨간 job이다.** 제목은 "배포 후 확인 실패: 운영 응답이 기대와 다르다"다. 열린 issue가 있으면
   댓글을 달고, 없으면 연다. 자동 릴리스 보류 issue(ADR 0081 결정 2)와 같은 꼴이다. 빨간 job은 GitHub가 실행자에게
   알린다.
4. **자동으로 되돌리지 않는다.**
   - 마이그레이션은 되돌릴 수 없다.
   - promote는 옛 릴리스로 되감지 않는다(ADR 0081 결정 4).
   - 미국 runner와 집 회선 사이의 흔들림이 되돌리기를 부르면 운영이 오락가락한다.

   되돌릴 일이면 사람이 되돌리는 PR을 병합한다. 그 병합이 다시 자동 릴리스가 된다.
5. **릴리스 전용 검사를 PR CI(validate.yml)에서 먼저 돌린다.** build.yml에서는 빼지 않는다. 새로 공개된 CVE나 PR
   밖에서 바뀐 입력은 릴리스 때 잡혀야 한다.
   - `delivery-checks`는 delivery 계약 시험과 lint를 PR마다 돌린다. Argo 엄격 lint는 `infra/`가 바뀐 PR에서 돌고,
     strict-peer 잠금 검사는 의존성이 바뀐 PR에서 돈다.
   - `image-scan`은 Dockerfile·`.dockerignore`·lockfile·`package.json`·`pyproject.toml`·`.trivyignore.yaml`이 바뀐
     PR에서 다섯 이미지를 로컬로 빌드해 같은 Trivy 판정을 한다. 레지스트리에는 쓰지 않는다. main 레인 캐시는 읽기만 한다.
   - 경로 판정은 `tools/agent-workflow/delivery-paths.mjs`가 소유한다. 검사를 정의하는 validate.yml이 바뀌면 둘 다 돈다.
   - 집계 job(required 이름 "아키텍처·테스트·빌드 검증")이 둘을 묶는다. 경로로 건너뛴 `image-scan`만 성공으로 친다.
   - 두 workflow의 명령·matrix·Trivy 설정이 같아야 한다. `infra/tests/test_build_contract.py`가 그 일치를 고정한다.

## Consequences

- 자동 릴리스 하나가 끝나는 시점이 "promote"에서 "운영 응답 확인"으로 늦춰진다. Argo polling 최대 3분에 롤아웃이
  더해진다. 사람은 기다리지 않는다.
- 로그인한 화면(장부 조회의 3초 예산)은 아직 재지 않는다. 기계가 로그인할 방법이 없다. 운영 로그인은 Google만 받고,
  저장한 세션 쿠키는 약 7일이면 끝난다. 그 방법은 따로 정한다(아래 "열린 질문").
- 이미지에 닿는 PR은 PR CI가 몇 분 길어진다. 다섯 이미지가 나란히 빌드되고, main 레인 캐시가 맞으면 짧아진다.
  나머지 PR은 경로 판정 job 하나(수 초)만 더해진다.
- 되돌리기: `verify-production` job을 지우면 된다. 서버 헤더는 남아도 해가 없다.

## 열린 질문: 로그인한 화면을 기계가 재는 방법

| 방안 | 필요한 것 | 문제 |
|---|---|---|
| 확인 전용 계정(사람 Google 계정)의 세션 쿠키를 GitHub secret에 둔다 | 계정 하나, 쿠키 갱신 | 약 7일마다 갱신해야 하고, Google 로그인 자동화는 막힌다 |
| 읽기 전용 기계 principal(서비스 토큰)을 둔다 | 새 인증 경로와 ADR, 전용 workspace, GitHub secret 하나 | 인증 경계를 새로 연다 |
| 클러스터 안의 기대값 점검(ADR 0046)이 내부에서 잰다 | Argo 쪽 변경 | 사용자가 겪는 공개 경로를 재지 않는다 |

## Rejected alternatives

- **Argo CD PostSync hook이나 Argo Rollouts 분석으로 클러스터 안에서 잰다.** 반영 시점은 가장 정확하다. 그러나 공개
  경로(Cloudflare·ingress)를 거치지 않는다. Rollout 전환은 ADR 0081에서 이미 보류했다.
- **Telegram으로도 알린다.** 봇 토큰은 클러스터 Secret(`eatbid-alerting`)에만 있다. GitHub에 두면 같은 자격이 두 곳에
  생긴다. 실패가 실제로 쌓여 issue 알림이 모자라다고 드러나면 다시 본다.
- **web에도 빌드 헤더를 붙인다.** Next의 `headers()`는 빌드 때 고정된다. `BUILD_SHA`는 런타임 단계에만 있어,
  빌드 단계로 끌어오면 web 이미지 캐시가 커밋마다 깨진다. web과 server는 같은 Argo 동기화에서 함께 바뀐다.
  확인 목록의 세 번 재시도가 그 사이의 몇십 초를 흡수한다.
- **PR CI에서 이미지 스캔을 매번 돌린다.** 우리 소스만 바뀐 PR은 같은 기반·같은 의존성 위라 스캔 결과가 main과 같다.
  매 PR 다섯 빌드를 쓸 이유가 없다.
