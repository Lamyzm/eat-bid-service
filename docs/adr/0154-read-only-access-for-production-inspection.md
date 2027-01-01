# 0154 — 운영을 조사할 때는 만료가 있는 보기 전용 접속을 쓴다

- Status: Accepted
- Date: 2027-01-01
- Supersedes: 없음. 대시보드가 쓰는 읽기 역할 `eatbid_grafana`는 그대로 둔다.
- 관련 작업: [#1622](https://github.com/Lamyzm/eat-bid-service/issues/1622)

## Context

사람과 에이전트는 운영 상태를 하루에 여러 번 조사하고, 배포는 Argo CD가 한다. 손으로 운영을 바꾸는 일은 드물다. 볼 때 쓰는 접속과 바꿀 때 쓰는
접속을 나누면 조사 명령을 승인 없이 편하게 부를 수 있고, 바꾸는 명령은 지금처럼 사람에게 묻는다.

조사에 필요한 것은 작업 상태와 로그, Argo CD 상태, 노드와 지표, 그리고 [진단 지도](../operations/diagnosis-map.md)의 질의가 읽는 표다.

## Decision

1. **클러스터 접속은 ServiceAccount `eatbid-ops-read` 하나다.** `eatbid` namespace의 작업 상태와 파드 로그, `argocd`의 Application, 노드와 지표만
   읽는다. Argo CD와 노드는 감시가 쓰는 역할을 그대로 쓴다. Secret과 ConfigMap, 파드 안 실행, 모든 쓰기 동사가 없다. 시험이 렌더된
   매니페스트에서 이 계정에 묶인 규칙 전부를 확인한다.
2. **토큰은 30일 뒤 만료되고 `pnpm ops:access`로 다시 받는다.** 문맥 이름은 `eatbid-prod-read`다. ServiceAccount를 지우면 이미 내준 토큰이 모두
   무효가 되고 Argo CD가 계정을 다시 만든다.
3. **DB는 조사용 읽기 역할 `eatbid_ops_read`로 읽는다.** `ingest`·`core`·`mart`·`monitoring`은 표를 모두 읽되, 기관 담당자의 연락처가 들 수 있는
   `ingest.normalized_record.normalized_payload`는 뺀다. `app`은 진단에 쓰는 열만 적어서 연다. 이름, 이메일, 전화번호, 세션, 사람이 쓴 글과 등록 번호
   열은 보이지 않는다. 표나 열이 늘어도 적기 전에는 보이지 않는다. 값을 계산하는 업체의 번호(`supplier_party_id`)는 진단에 필요해 보이고, 그 업체의
   공개 정보는 `core`에 있다. 그 업체가 어느 계정의 것인지 잇는 열은 `app`에서 열지 않는다.
4. **DB까지는 postgres 파드로 가는 port-forward로 연결한다.** 연결은 명령이 도는 동안만 있고 DB를 밖으로 열지 않는다. postgres는
   `infra/base/postgres-hba.conf`를 써서 TCP로 온 접속 모두에 비밀번호를 요구한다.
5. **연결할 수 있는 곳은 ValidatingAdmissionPolicy가 정한다.** RBAC은 파드 이름의 앞부분이나 Service proxy의 경로를 조건으로 쓸 수 없다. 정책
   `eatbid-ops-read-connect`가 이 계정의 port-forward를 postgres 파드로, Service proxy를 `ops:status`가 부르는 세 경로로 제한한다.
6. **조사 명령은 이 접속을 기본으로 쓴다.** `pnpm ops:status`, `pnpm ops:status:sql`, `pnpm ops:sql`이다. 접속이 없거나, 만료됐거나, 서버가 받지
   않으면 까닭과 갱신 명령을 보여 주고 끝난다. 관리자 문맥으로 바꿔 다시 시도하지 않는다.
7. **비밀번호는 Infisical `prod:/tooling/ops-read`가 소유한다.** 클러스터 Secret `eatbid-ops-read-db`로 전달하고, `pnpm ops:access`가 읽어 사용자
   폴더의 libpq 비밀번호 파일에 쓴다.

## Consequences

- 이 버전을 배포하면 postgres가 접속 규칙을 바꾸느라 한 번 다시 시작한다. `Recreate`라 그동안 DB에 연결할 수 없다.
- 역할과 비밀번호는 승인을 받아 [운영 절차](../operations/accounts-and-secrets.md)대로 만든다. 역할이 없어도 배포는 멈추지 않는다.
- `pnpm ops:speed`는 관리자 문맥을 계속 쓴다. 로그 저장소의 자격을 밖으로 꺼내지 않으려고 저장소 파드 안에서 명령을 실행하기 때문이다.
- 등록 번호를 읽는 질의는 이 역할로 돌지 않는다. 등록 사업장이 값을 받았는지는 감시 회차가 원장에 적은 판정으로 본다.
- 진단 지도의 질의는 통합 시험이 이 역할로 모두 실행한다. 읽을 수 없는 표를 쓰는 질의를 더하면 시험이 실패한다.

## Rejected alternatives

- **`eatbid_grafana`를 함께 쓴다.** 진단 지도의 질의에 필요한 표가 없다. 조사 때문에 권한을 넓히면 대시보드도 같이 넓어지고, 회전도 같이 해야 한다.
- **감시용 ServiceAccount의 토큰을 받는다.** 감시 회차와 조사의 수명주기가 다르다. 조사 토큰을 폐기하면 감시가 같이 멈춘다.
- **DB를 NodePort나 tailnet으로 연다.** 조사하지 않는 동안에도 열려 있다.
- **질의를 대신 받는 파드를 둔다.** 배포하고 인증할 것이 하나 늘어난다.
- **인증서로 로그인한다.** Kubernetes의 클라이언트 인증서는 만료 전에 무효로 만들 수 없다.
