# 0088 — 배포 뒤 확인용 읽기 전용 기계 principal을 둔다

- Status: Accepted
- Date: 2026-12-09
- Supersedes: 없음. [ADR 0032](0032-authentication-and-authorization-boundary.md)의 인증 경계에 사람 세션이 아닌 두 번째 주체를 더하고,
  [ADR 0086](0086-post-deploy-check-and-release-checks-in-pr.md)의 "열린 질문"(로그인한 화면을 기계가 재는 방법)을 닫는다.
- 관련 작업: #358, #349

## Context

배포 뒤 확인(ADR 0086)은 로그인 없이 볼 수 있는 화면만 잰다. 사장님이 가장 오래 기다리는 조회는 장부(사업장별 지난 12달)이고
웹 예산이 3초다. 이 조회는 로그인해야 열린다.

- 운영 로그인은 Google만 받는다. 기계가 Google 로그인을 자동으로 할 수는 없다.
- 저장한 세션 쿠키는 약 7일이면 끝난다. 그래서 GitHub secret에 쿠키를 두면 주마다 사람이 갈아야 한다.
- 클러스터 안에서 재면 사용자가 거치는 공개 경로(Cloudflare·ingress)를 재지 못한다.

사용자가 세 방안 중 읽기 전용 기계 principal을 골랐다(2026-12-08).

## Decision

1. **토큰은 `app.machine_credential` 행 하나다.**
   - 열은 principal, 토큰 sha256, 라벨(누가 왜), 발급·만료·회수 시각이다.
   - 토큰 원문은 저장하지 않는다. 토큰은 `ebm_` + 32바이트 난수(base64url)라 소금 없는 sha256으로 충분하다.
   - 만료는 필수이고 발급 뒤 400일을 넘지 못한다(DB 제약). 기본은 90일이다.
   - 회전은 새 행을 발급하고 GitHub secret을 바꾼 뒤 옛 행의 `revoked_at`을 채우는 것이다. 행을 지우지 않는다.
2. **범위는 DB가 아니라 코드가 정한다.**
   - 기계 토큰은 `@MachineReadable()`가 붙은 handler에서만 principal이 된다. 지금은 장부 GET 둘(사업장별·기관별)이다.
   - 표시가 없거나 GET·HEAD가 아닌 요청은 토큰이 유효해도 403이다. 토큰 조회 전에 막는다.
   - 범위 열을 두면 DB 한 줄을 바꿔 쓰기 권한이 생길 길이 열려서다.
3. **기계는 사람 권한으로 넘어가지 않는다.**
   - 기계 요청에는 사람 세션 주체(`AuthenticatedSubject`)를 싣지 않는다. 그래서 사람 정보를 읽는 handler는 401이다.
   - 운영자 guard와 계정 초기화 guard는 기계 토큰을 보면 403이다. 같은 요청에 쿠키가 함께 실려도 마찬가지다.
4. **기계 principal은 전용 workspace의 소유자다.**
   - 사람 principal과 같은 기본 workspace·membership 경로로 해소한다. 그래서 장부가 기계에게만 다른 줄을 내지 않는다.
   - 그 workspace에는 사업장 하나를 등록하고 자리(seat)는 주지 않는다. 공고 배정에 끼지 않게 하려는 것이다.
5. **준비·발급·회수는 사람이 운영 DB에 SQL로 한다.**
   - `tools/ops/machine-credential.mjs`는 SQL과 토큰만 출력하고 DB에 접속하지 않는다.
   - 절차는 `docs/operations/machine-credential.md`가 소유한다.
   - 서버에는 이 표의 쓰기 경로가 없다. 운영자 권한(`operator_grant`)과 같은 방식이다.
6. **verify-production이 장부를 잰다.**
   - GitHub secret `EATBID_PROBE_TOKEN`과 변수 `EATBID_PROBE_BUSINESS_ID`가 있으면 이번 KST 달까지 12달 창으로 장부를 부른다.
     200이 3초 안에 와야 한다.
   - 둘 중 하나라도 없으면 장부 확인만 건너뛰고 경고한다.

## Consequences

- 이 변경은 마이그레이션을 담는다. 그래서 자동 릴리스가 보류하고 사람이 릴리스한다(ADR 0081 결정 2).
- 사람이 할 일은 넷이다.
  - 운영 DB에서 준비 SQL을 돌린다.
  - 토큰을 발급한다.
  - GitHub secret `EATBID_PROBE_TOKEN`을 등록한다.
  - GitHub 변수 `EATBID_PROBE_BUSINESS_ID`를 등록한다.

  그 전까지 장부 확인은 경고만 남긴다.
- 토큰이 새면 그 workspace의 장부 두 경로를 읽을 수 있다. 사업장은 공개 사업자번호 하나이고, 장부에는 그 업체의 낙찰 사실과
  eatbid 값(학습 맞춤이 켜졌을 때만)이 실린다. 전용 workspace의 학습 맞춤은 켜지 않는다. 회수는 SQL 한 줄로 즉시 된다.
- 기계 토큰을 받을 operation을 늘리려면 handler에 `@MachineReadable()`를 붙이는 코드 변경과 리뷰가 필요하다.
- 되돌리기: verify-production에서 secret을 지우면 장부 확인이 멈춘다. 토큰은 회수 SQL로 끊는다. 표는 남아도 해가 없다.

## Rejected alternatives

- **Better Auth API key plugin.** 사람 user에 매단 키라 기계용 가짜 user가 생긴다. 키마다 쓰기 범위를 주는 모델이라
  "읽기만"을 서버 코드가 아니라 저장된 설정이 정한다.
- **토큰 해시를 서버 환경변수에 둔다.** 마이그레이션은 없다. 그러나 회전마다 클러스터 Secret과 재배포가 필요하다. 회수·만료
  이력도 남지 않는다.
- **`identity_subject`에 토큰 해시를 subject로 넣는다.** 표를 더하지 않아도 된다. 그러나 외부 정체성 표에 자격증명을 섞게 되고,
  만료·회수를 표현할 곳이 없다.
- **확인 전용 Google 계정의 쿠키를 secret에 둔다.** 주마다 사람이 갈아야 한다. 사람 계정 하나가 기계에 묶인다.
