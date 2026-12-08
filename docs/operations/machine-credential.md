---
id: OPS-MACHINE-CREDENTIAL
status: active
canonical_for: machine-credential-setup-issue-rotate-revoke-procedure
last_reviewed: 2026-12-09
review_trigger: machine-credential-table-or-machine-readable-guard-change
---

# 배포 뒤 확인용 기계 토큰 준비·발급·회전·회수

배포 뒤 확인(build.yml `verify-production`)이 장부 조회를 3초 예산으로 재려면 읽기 전용 기계 토큰이 필요하다
([ADR 0088](../adr/0088-read-only-machine-principal.md)). 토큰은 `app.machine_credential`의 행 하나이고, 장부 GET 두 경로에서만
받는다. 준비·발급·회수는 화면이나 API가 아니라 이 절차로 한다. 요청 경로가 자격을 스스로 만들 수 없게 하려는 것이다.

`tools/ops/machine-credential.mjs`는 SQL과 토큰을 출력만 한다. 운영 DB에는 사람이 직접 실행한다. 실행 경로는
[운영 DB 쓰기 절차](operator-grant.md)와 같다.

이 절차는 마이그레이션 `20261208164343_machine_credential`이 운영에 반영된 뒤에 한다.

## 1. 준비(한 번)

장부가 실제 줄을 싣도록 공고를 꾸준히 넣는 업체의 사업자등록번호 하나를 고른다. 계약 업체는 피한다. 기계 workspace에는
자리(seat)를 주지 않으므로 공고 배정에는 끼지 않는다.

```powershell
node tools/ops/machine-credential.mjs setup --business-number <10자리>
```

출력된 SQL을 운영 DB에서 한 번 실행한다. 결과로 `registered_business_id`·`workspace_id`·`principal_id`가 나온다.

- `registered_business_id`는 GitHub 저장소 **변수** `EATBID_PROBE_BUSINESS_ID`에 넣는다.
- `principal_id`는 다음 단계에서 쓴다.

## 2. 발급

```powershell
node tools/ops/machine-credential.mjs issue --principal <principal_id> --label "배포 확인 — <날짜> <발급한 사람>"
```

출력 첫 줄의 `token: ebm_…`을 GitHub 저장소 **secret** `EATBID_PROBE_TOKEN`에 넣는다. 아래 SQL을 운영 DB에서 실행한다.
DB에는 sha256만 들어간다. 토큰 원문은 이 출력에만 있으니, 화면을 닫으면 다시 볼 수 없다.

기본 유효기간은 90일이다(`--days`로 1~400일). 만료가 다가오면 3으로 회전한다.

## 3. 회전

1. 2를 다시 해서 새 토큰을 발급하고 secret을 바꾼다.
2. 다음 자동 릴리스의 `verify-production` 로그에서 "장부 조회(기계 토큰)"가 200인지 본다.
3. 옛 토큰을 4로 회수한다.

옛 토큰과 새 토큰은 회수 전까지 둘 다 통한다. 그래서 secret을 바꾸는 동안 확인이 끊기지 않는다.

## 4. 회수

```sql
select machine_credential_id, label, issued_at, expires_at, revoked_at
from app.machine_credential order by issued_at desc;
```

```powershell
node tools/ops/machine-credential.mjs revoke --id <machine_credential_id>
```

출력 SQL을 실행하면 그 토큰은 다음 요청부터 401이다. 행은 지우지 않는다.

토큰이 샜다고 의심되면 바로 회수하고 2로 새로 발급한다. 샌 토큰으로 할 수 있는 일은 기계 workspace의 장부 두 경로를 읽는 것뿐이다.

## 5. 확인이 건너뛰어질 때

`verify-production` 로그에 "장부 확인을 건너뛴다" 경고가 나오면, secret `EATBID_PROBE_TOKEN`이나 변수 `EATBID_PROBE_BUSINESS_ID`가
없거나 사업장 id가 숫자가 아니다. 장부 확인이 401로 실패하면 토큰이 만료·회수됐거나 secret이 잘못 들어간 것이다. 403이면 서버의
`@MachineReadable()` 표시가 빠진 것이다.
