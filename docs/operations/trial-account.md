---
id: OPS-TRIAL-ACCOUNT
status: active
canonical_for: trial-account-creation-session-and-rollback-procedure
last_reviewed: 2027-01-02
review_trigger: workspace-kind-trial-session-or-value-split-change
---

# 체험 계정을 만들고, 업체를 바꾸고, 정리하는 절차

**체험 계정은 고객과 같은 값을 보지만 고객의 번호와 수에 영향을 주지 않는 계정 하나다.** 규칙과 까닭은
[ADR 0159](../adr/0159-trial-account-for-customer-view-checks.md)가 소유하고, 이 문서는 순서만 적는다.

**운영에 만드는 일은 제품 책임자의 승인을 받은 뒤에만 한다.** 코드 병합이나 배포는 승인이 아니다. 고른 업체의 이름과 번호는 저장소, issue, PR에 적지 않는다.

## 1. 계정 만들기

`trial`을 아는 서버가 배포된 뒤에만 만든다. 앞 버전은 이 계정을 고객으로 읽는다. 체험 계정은 하나만 만들 수 있고, 이미 있으면 아래 문장은 통째로 실패하고
아무것도 남기지 않는다. 이용권 1년을 함께 만든다.

<!-- trial-account:create 시험이 이 블록을 그대로 실행한다. -->
```sql
with login as (
  insert into app.auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt")
  values ('trial-account', '고객 화면 점검', 'trial-account@eatbid.invalid', false, now(), now())
  returning id
), person as (
  insert into app.principal default values returning principal_id
), identity as (
  insert into app.identity_subject (principal_id, provider, issuer, subject)
  select person.principal_id, 'better-auth', 'urn:eatbid:auth', login.id from person, login
), account as (
  insert into app.workspace (name, kind) values ('고객 화면 점검', 'trial') returning workspace_id
), membership as (
  insert into app.workspace_membership (workspace_id, principal_id, role)
  select account.workspace_id, person.principal_id, 'owner' from account, person
), home as (
  insert into app.principal_default_workspace (principal_id, workspace_id)
  select person.principal_id, account.workspace_id from account, person
), pass as (
  insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
  select account.workspace_id, date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul',
         date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' + interval '1 year', 'pilot', person.principal_id, now()
    from account, person
)
select workspace_id from account;
```

돌려준 계정 번호를 적어 둔다. 운영자 화면의 고객 목록에는 나오지 않으므로 `/admin/customers/<계정 번호>` 주소로 연다.

## 2. 점검할 업체와 자리 바꾸기

1. `/admin/customers/<계정 번호>`에서 앞 업체를 빼고 자리(지역과 품목)를 바꾼다.
2. 새 사업자번호를 아래 문장으로 넣는다. 번호는 `psql`의 `numbers` 변수에 쉼표로 이어 준다. 운영자 화면에는 사업자번호를 넣는 칸이 없고, 체험 세션은 읽기
   전용이라 고객 화면에서도 등록할 수 없다.
3. 다음 값 작업이 끝날 때까지 기다린다. 그 전에는 값이 `계산 전`으로 보인다. 새 고객도 같다.

<!-- trial-account:add-numbers 시험이 이 블록을 그대로 실행한다. -->
```sql
insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
select membership.workspace_id, line.business_number, membership.principal_id
  from app.workspace workspace
  join app.workspace_membership membership on membership.workspace_id = workspace.workspace_id
 cross join unnest(string_to_array(:'numbers', ',')) as line (business_number)
 where workspace.kind = 'trial';
```

고객이 등록한 번호를 넣으면 그 고객과 같은 금액이 보인다.

바꾼 뒤의 점검은 `pnpm check:customer` 하나로 한다. 세션도 그 명령이 받는다. 순서는 [점검 스킬](../../.agents/skills/eatbid-customer-check/SKILL.md)에 있다.

## 3. 세션 받기

쿠키는 표준 출력으로만 나온다. 부르는 쪽은 메모리에만 두고 파일, 로그, 화면에 남기지 않는다. 세션은 10분 뒤에 끝난다. 새로 받으면 앞의
세션은 지워지고, 그 쿠키는 길어도 1분 안에 쓸 수 없게 된다.

```bash
kubectl --context eatbid-prod -n eatbid exec deploy/server -- /nodejs/bin/node dist/platform/auth/trial-session.js
```

계정이 없거나 조건에 맞지 않으면 쿠키 없이 종료 코드 1로 끝난다. 구성원이 정확히 하나인지, 그 사람의 기본 계정이 체험 계정인지, 운영자 권한이나 연결된 Google 계정이
없는지 확인한다.

## 4. 롤백하거나 그만 쓸 때

**서버를 `trial`을 모르는 버전으로 롤백하기 전에 모든 자리에서 먼저 뺀다.** 이전 버전은 이 계정을 고객으로 읽어 공고의 번호를 준다. 자리가 없으면 번호를 받지
않는다. 사업장도 빼면 번호의 주인을 정하는 데에도 들지 않는다. 고객 목록에도 `고객 화면 점검` 계정이 나온다.

그만 쓸 때도 같은 화면에서 자리와 사업장을 빼고 이용권을 해지한다. 계정은 지우지 않는다.
