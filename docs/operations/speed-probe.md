---
id: OPS-SPEED-PROBE
status: active
canonical_for: speed-probe-account-and-token-procedure
last_reviewed: 2027-01-01
review_trigger: workspace-kind-or-speed-probe-session-change
---

# 화면 속도 점검 계정을 만들고 끄는 절차

**점검 계정과 토큰을 둘 다 넣어야 서버가 점검 세션을 내준다.** 하나라도 없으면 서버는 세션을 내주지 않고, 다른 기능은 그대로 동작한다. 규칙과 까닭은
[ADR 0151](../adr/0151-speed-probe-account-with-read-only-session.md)이 소유하고, 이 문서는 만들고 확인하고 끄는 순서만 적는다.

**운영에 만드는 일은 제품 책임자의 승인을 받은 뒤에만 한다.** 코드 병합이나 배포는 승인이 아니다.

## 1. 등록할 업체 고르기

공개된 투찰 자료가 있는 업체 10곳을 고른다. 지어낸 번호로는 화면이 비어 속도가 실제보다 빠르게 나온다.

- 최근 석 달 동안 매주 투찰했다.
- 투찰한 지역과 품목이 한 곳에 몰려 있지 않다.
- **고객이 등록한 번호가 아니다.** 아래 조회의 결과가 비어 있어야 한다. 마감한 공고의 값은 사업자번호로 찾으므로, 번호가 같으면 그 고객이 받았던
  값이 점검 화면에 보인다. 나중에 고객이 되면 5절의 방법으로 다른 업체로 바꾼다.

```sql
select distinct registration.business_number
  from app.registered_business registration
  join app.workspace workspace on workspace.workspace_id = registration.workspace_id
 where workspace.kind = 'customer' and registration.revoked_at is null
   and registration.business_number = any (string_to_array(:'numbers', ','));
```

고른 업체의 이름과 번호는 저장소, issue, PR에 적지 않는다.

## 2. 점검 계정 만들기

화면이나 API로 만들지 않는다. 가입과 등록 명령은 운영 사건을 남겨 새 고객 알림을 보낸다. 번호는 `psql -v numbers=번호,번호,…`로 넘긴다.
점검 계정은 하나만 만들 수 있다. 이미 있으면 아래 문장은 통째로 실패하고 아무것도 남기지 않는다.

<!-- speed-probe:create-account 시험이 이 블록을 그대로 실행한다. -->
```sql
with login as (
  insert into app.auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt")
  values ('speed-probe', '화면 속도 점검', 'speed-probe@eatbid.invalid', false, now(), now())
  returning id
), person as (
  insert into app.principal default values returning principal_id
), identity as (
  insert into app.identity_subject (principal_id, provider, issuer, subject)
  select person.principal_id, 'better-auth', 'urn:eatbid:auth', login.id from person, login
), account as (
  insert into app.workspace (name, kind) values ('화면 속도 점검', 'probe') returning workspace_id
), membership as (
  insert into app.workspace_membership (workspace_id, principal_id, role)
  select account.workspace_id, person.principal_id, 'owner' from account, person
), home as (
  insert into app.principal_default_workspace (principal_id, workspace_id)
  select person.principal_id, account.workspace_id from account, person
)
insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
select account.workspace_id, line.business_number, person.principal_id
  from account, person, unnest(string_to_array(:'numbers', ',')) as line (business_number);
```

이용권은 발급하지 않는다. 서버가 점검 계정을 이용권이 있는 계정처럼 다루므로 화면은 끝까지 열린다. 값은 계산하지 않아 `계산 전`으로 보인다.
자리에도 넣지 않는다. 운영자 API는 점검 계정을 없는 계정으로 답하고(ADR 0152), 서버는 점검 계정을 번호를 나눠 받는 고객으로 세지 않는다(ADR 0156).
Google 계정을 잇지 않으므로 로그인 화면으로는 이 계정에 들어갈 수 없다.

## 3. 토큰 넣기

1. 32자 이상의 임의 문자열을 만든다. 더 짧으면 서버가 시작하지 않는다.
2. Infisical `prod:/runtime/server`에 `EATBID_SPEED_PROBE_TOKEN`으로 넣는다. 명령과 주의할 점은 [Infisical 절차](infisical.md)를 따르고 값은 화면에 출력하지 않는다.
3. Secret `eatbid-database-api`에 키가 생긴 것을 확인한 뒤 서버를 다시 시작한다. 서버는 시작할 때만 토큰을 읽는다.

속도를 재는 Workflow가 생기면 같은 값을 `prod:/runtime/dataplane`에도 넣는다. 한쪽만 바꾸면 세션 요청이 401로 끝난다.

## 4. 확인

서버 로그의 `probe_session_requested`에 요청 결과가 남는다.

| `status` | 뜻 | 할 일 |
|---|---|---|
| 204 | 세션을 내줬다 | 없음 |
| 401 | 토큰이 없거나 다르다 | 두 경로의 값을 다시 맞춘다 |
| 409 | 점검 계정이 없거나 조건에 맞지 않는다 | 구성원이 정확히 하나인지, 그 사람의 기본 계정이 점검 계정인지 본다. 운영자 권한, 이용권, 연결된 Google 계정이 없어야 한다 |
| 503 | DB에 연결하지 못했다 | 같은 로그의 오류 분류를 본다 |

응답이 404이고 이 로그가 없으면 서버가 토큰 없이 시작한 것이다. 3절을 다시 확인한다.

점검 계정의 요청은 완료 로그에 `probe_request_completed`로 남는다. 고객의 속도를 세는 `pnpm ops:speed`는 `request_completed`만 읽으므로 섞이지 않는다.

## 5. 업체 바꾸기와 끄기

업체를 바꿀 때는 뺄 번호의 `revoked_at`을 채우고 새 번호를 넣는다. `business_number`를 고쳐 쓰지 않는다. 점검 세션은 읽기 전용이라 화면에서는
등록할 수 없다. 새 번호도 1절의 조회로 고객의 번호가 아닌지 먼저 확인한다.

```sql
update app.registered_business registration
   set revoked_at = now()
  from app.workspace workspace
 where workspace.workspace_id = registration.workspace_id and workspace.kind = 'probe'
   and registration.revoked_at is null and registration.business_number = any (string_to_array(:'numbers', ','));
```

<!-- speed-probe:add-numbers 시험이 이 블록을 그대로 실행한다. -->
```sql
insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
select membership.workspace_id, line.business_number, membership.principal_id
  from app.workspace workspace
  join app.workspace_membership membership on membership.workspace_id = workspace.workspace_id
 cross join unnest(string_to_array(:'numbers', ',')) as line (business_number)
 where workspace.kind = 'probe';
```

끌 때는 Infisical에서 `EATBID_SPEED_PROBE_TOKEN`을 지우고 서버를 다시 시작한다. 이미 내준 세션도 10분이 지나면 쓸 수 없다. 계정은 지우지 않아도 된다.

**서버를 점검 계정이 생기기 전 버전으로 롤백할 때는 점검 계정의 번호를 먼저 모두 뺀다.** 이전 버전은 계정의 종류를 몰라 점검 계정을 고객으로
읽는다. 위의 첫 문장으로 번호를 빼면 고객의 번호나 값에는 영향을 주지 않는다. 고객 목록에는 `화면 속도 점검` 계정이 한 줄 보인다.
