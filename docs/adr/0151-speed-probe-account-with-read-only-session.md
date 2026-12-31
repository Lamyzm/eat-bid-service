# 0151 — 로그인한 화면의 속도는 점검 계정 하나와 10분짜리 읽기 전용 세션으로 잰다

- Status: Accepted
- Date: 2027-01-01
- Supersedes: 없음. [ADR 0032](0032-authentication-and-authorization-boundary.md)의 로그인 경계에 읽기 전용 세션을,
  [ADR 0089](0089-account-pass-gates-values.md)의 이용권 판정에 점검 계정 통과를 더한다.
- 관련 작업: [#1562](https://github.com/Lamyzm/eat-bid-service/issues/1562),
  [ADR 0086](0086-post-deploy-check-and-release-checks-in-pr.md)(배포 뒤 확인),
  [ADR 0125](0125-operation-performance-budget-declared-and-checked.md)(operation 성능 기준)

## Context

배포 뒤 확인(ADR 0086)은 로그인 없이 열리는 주소만 재고, `pnpm ops:speed`는 API 응답 시간만 센다. 고객이 실제로 여는 화면은 모두 로그인 뒤에
있어, 배포 때문에 화면이 느려져도 고객이 열기 전에는 알 수 없다.

로그인은 Google 하나다(ADR 0032). 자동으로 도는 작업이 Google 로그인을 거칠 수는 없으므로 서버가 세션을 내줄 다른 길이 필요하다. 그 길이 고객
계정에 쓰이거나, 점검 때문에 고객의 자료와 숫자가 달라지면 안 된다.

## Decision

1. **점검 계정은 하나이고 `app.workspace.kind`로 구분한다.** 값은 `customer`와 `probe` 둘이고, 가입이 만드는 계정은 늘 `customer`다. 부분 unique
   `workspace_single_probe_key`가 `probe`를 하나로 제한한다. 이름이나 이메일로 구분하지 않는다. 계정은 운영 절차의 SQL로만 만들고, 로그인 제공자를
   잇지 않아 로그인 화면으로는 들어갈 수 없다.
2. **서버가 클러스터 안의 호출자에게 세션을 내준다.** `POST /internal/speed-probe/session`이 Bearer 토큰을 확인하고 세션 쿠키를 돌려준다. 계정을
   고르는 입력은 없다. 서버가 구분 열로 점검 계정을 찾고, 구성원이 정확히 하나이고 그 사람의 기본 계정이 점검 계정이며 운영자 권한이 없을 때만
   내준다. 바깥 요청은 `/api`만 서버로 가므로 이 경로에는 클러스터 안에서만 연결할 수 있다.
3. **내준 세션은 만든 지 10분이 지나면 끝난다.** 서버가 만든 시각으로 판정하므로 저장된 만료 시각이 늘어나도 달라지지 않는다. 새로 내주면 앞의
   세션은 지워진다.
4. **점검 세션은 읽기만 한다.** 표시는 `app.auth_session."readOnly"`이고 서명된 쿠키 사본에도 실린다. 공개 API에서는 GET·HEAD가 아닌 요청과 운영자
   operation을, `/api/auth` 아래에서는 `GET /get-session`이 아닌 요청을 403으로 거절한다. operation마다 적지 않고 모든 guard가 지나는 한 곳에서
   판정하므로 새 쓰기 operation도 저절로 막힌다.
5. **GET이 저장하는 네 가지를 점검 계정에서는 저장하지 않는다.** 화면에 보인 값 기록, 공고마다 주는 번호, 사업장끼리의
   금액 배정, 업체 찾기 횟수다.
6. **이용권은 발급하지 않고 판정 한 곳에서 통과시킨다.** 이용권 줄이 있으면 값 계산 대상과 번호 묶음에 들어간다. 점검 계정의 값은 `계산 전`으로
   보이고 화면은 끝까지 그려진다.
7. **고객을 세거나 고르는 조회는 점검 계정을 뺀다.** 고객 목록과 할 일, 시장 자리 후보, 지난 값을 미리 만드는 대상, 번호의 주인을 정하는
   조회다. 점검 계정이 고객과 같은 번호를 등록해도 고객 쪽 답이 달라지지 않는 것을 통합 시험이 지킨다.
8. **점검 요청은 완료 로그에 `probe_request_completed`로 남긴다.** `pnpm ops:speed`는 `request_completed`만 읽으므로 고객의 속도에 섞이지 않는다.
9. **토큰은 선택 설정이다.** `EATBID_SPEED_PROBE_TOKEN`이 없으면 서버는 세션을 내주지 않고(503) 나머지는 그대로 동작한다.

## Consequences

- 이 버전을 배포하는 것만으로는 달라지는 것이 없다. 점검 계정과 토큰은 승인을 받아 [운영 절차](../operations/speed-probe.md)대로 넣는다.
- 고객을 세는 조회를 새로 쓸 때는 `platform/database/not-probe-workspace.ts`의 조건을 함께 쓴다. 운영자 화면의 조회는 통합 시험이 비교하지만, 새
  조회는 시험의 비교 목록에 더해야 지켜진다.
- 새 GET operation은 통합 시험이 저절로 함께 부른다. 저장하는 GET을 더하면 점검 계정을 막기 전까지 시험이 실패한다.
- 점검이 재는 화면에는 계산된 값이 없다. 값이 채워진 고객 화면보다 그릴 것이 조금 적다. 같은 화면을 배포 전후로 비교하는 데에 쓰고, 고객이 겪는
  시간 그 자체로 읽지 않는다.
- 화면을 재는 Workflow와 알림은 같은 issue의 다음 변경이 더한다.

## Rejected alternatives

- **점검 계정에 이용권을 발급한다.** 이용권의 끝나는 날을 관리해야 하고, 이용권 줄을 읽는 조회마다 제외 조건을 더해야 한다.
- **오래 쓰는 쿠키를 만들어 Secret에 둔다.** 갱신을 사람이 해야 하고, 새어 나갔을 때 쓸 수 있는 시간이 길다.
- **세션을 내주는 서버를 다른 포트로 띄운다.** 포트, Service, NetworkPolicy가 하나씩 늘어난다. Ingress가 이미 `/api`만 서버로 보내고, web의 캐시
  무효화(ADR 0036)도 `/internal` 경로와 토큰으로 같은 일을 한다.
- **계정의 구분만 두고 세션에는 표시하지 않는다.** 세션만 확인하고 계정은 조회하지 않는 읽기가 많아, 점검인지 알려면 그 요청마다 조회가 하나씩
  늘어난다.
- **점검 계정 ID를 서버 설정에 둔다.** 설정과 DB가 어긋나면 다른 계정의 세션을 내줄 수 있다. DB의 구분 열에서 찾으면 어긋날 자리가 없다.

## 출처

- Better Auth 1.7.16 `packages/better-auth/src/api/index.ts`(경로 없는 endpoint는 router에 오르지 않는다),
  `packages/better-auth/src/db/internal-adapter.ts`(`createSession`의 만료 계산과 덮어쓰기),
  `packages/better-auth/src/api/routes/session.ts`(로그인 유지를 끈 세션에는 갱신을 권하지 않는다)
