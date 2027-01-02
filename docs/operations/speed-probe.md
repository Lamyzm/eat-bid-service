---
id: OPS-SPEED-PROBE
status: active
canonical_for: speed-probe-account-token-and-alert-procedure
last_reviewed: 2027-01-01
review_trigger: workspace-kind-speed-probe-session-or-speed-probe-workflow-change
---

# 화면 속도 점검을 켜고, 알림에 대응하고, 끄는 절차

**화면이 느리다는 알림을 받았다면 [6절](#6-느려졌다는-알림에-대응하기)부터 읽는다.**

점검을 켜려면 점검 계정, 토큰, 예약을 차례로 준비한다(1~5절). 계정과 토큰이 둘 다 있어야 서버가 점검 세션을 내주고, 하나라도 없으면 다른 기능만 그대로
동작한다. 규칙과 까닭은 [ADR 0151](../adr/0151-speed-probe-account-with-read-only-session.md)(계정과 세션)과
[ADR 0153](../adr/0153-post-deploy-screen-speed-measured-by-cron-workflow.md)(재는 방법과 알림)가 소유하고, 이 문서는 순서만 적는다.

**운영에 만드는 일은 제품 책임자의 승인을 받은 뒤에만 한다.** 코드 병합이나 배포는 승인이 아니다.

## 1. 등록할 업체 고르기

공개된 투찰 자료가 있는 업체 10곳을 고른다. 지어낸 번호로는 화면이 비어 속도가 실제보다 빠르게 나온다.

- 최근 석 달 동안 매주 투찰했다.
- 투찰한 지역과 품목이 한 곳에 몰려 있지 않다.
- **고객이 등록한 번호가 아니다.** 아래 조회의 결과가 비어 있어야 한다. 마감한 공고의 값은 사업자번호로 찾으므로, 번호가 같으면 그 고객이 받았던
  값이 점검 화면에 보인다. 나중에 고객이 되면 7절의 방법으로 다른 업체로 바꾼다.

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
넣을 공고 위에는 `이용권이 있으면 eatbid 추천이 보여요` 안내가 남는다. 발급 기록을 읽는 안내라서 그렇고, 화면이 읽는 자료는 고객과 같다.
자리에도 넣지 않는다. 운영자 API는 점검 계정을 없는 계정으로 답하고(ADR 0152), 서버는 점검 계정을 번호를 나눠 받는 고객으로 세지 않는다(ADR 0156).
Google 계정을 잇지 않으므로 로그인 화면으로는 이 계정에 들어갈 수 없다.

## 3. 토큰 넣기

1. 32자 이상의 임의 문자열을 만든다. 더 짧으면 서버가 시작하지 않는다.
2. Infisical `prod:/runtime/server`와 `prod:/runtime/dataplane` 두 곳에 같은 값을 `EATBID_SPEED_PROBE_TOKEN`으로 넣는다. 한쪽만 바꾸면 세션 요청이 401로
   끝나고, 서버 쪽에만 넣으면 재는 회차가 건너뛴다. 명령과 주의할 점은 [Infisical 절차](infisical.md)를 따르고 값은 화면에 출력하지 않는다.
3. Secret `eatbid-database-api`와 `eatbid-database-dataplane`에 키가 생긴 것을 확인한 뒤 서버를 다시 시작한다. 서버는 시작할 때만 토큰을 읽는다.

## 4. 세션 확인

서버 로그의 `probe_session_requested`에 요청 결과가 남는다.

| `status` | 뜻 | 할 일 |
|---|---|---|
| 204 | 세션을 내줬다 | 없음 |
| 401 | 토큰이 없거나 다르다 | 두 경로의 값을 다시 맞춘다 |
| 409 | 점검 계정이 없거나 조건에 맞지 않는다 | 구성원이 정확히 하나인지, 그 사람의 기본 계정이 점검 계정인지 본다. 운영자 권한, 이용권, 연결된 Google 계정이 없어야 한다 |
| 503 | DB에 연결하지 못했다 | 같은 로그의 오류 분류를 본다 |

응답이 404이고 이 로그가 없으면 서버가 토큰 없이 시작한 것이다. 3절을 다시 확인한다.

점검 계정의 요청은 완료 로그에 `probe_request_completed`로 남는다. 고객의 속도를 세는 `pnpm ops:speed`는 `request_completed`만 읽으므로 섞이지 않는다.

## 5. 예약 켜기

`infra/base/workflows/speed-probe.yaml`의 `suspend`와 `infra/tests/test_speed_probe_contract.py`의 단언을 함께 바꾸는 PR 하나로 켠다. 운영 클러스터에서 손으로
바꾸면 다음 동기화가 저장소의 값으로 되돌린다.

켠 뒤 첫 46분이나 56분 회차가 지금 버전을 잰다. 로그에 표가 보이면 된 것이다. 성공한 파드는 바로 지워지므로 로그는 OpenObserve나 R2 사본에서
읽는다([진단 지도](diagnosis-map.md)). 이미지를 처음 받는 회차는 몇 분 더 걸린다.

**처음 열 회차는 느려졌다는 알림도, 재지 못한 화면이 있다는 알림도 없다.** 표와 로그에만 남는다. 회차 자체가 실패한 알림은 온다. 이 기간에는 화면마다 같은 버전을 두 번 재므로, 표의 `이번`과 `다시 잰 값`의 차이로 `judge.mjs`의 기준값(30%, 0.3초)이 알맞은지
본다. 두 값이 기준보다 크게 다른 화면이 있으면 켜 둔 채 기준값을 고친다.

## 6. 느려졌다는 알림에 대응하기

알림은 새 버전에서 두 번 이어서 느렸던 화면에만 온다. 다음 버전이 느리지 않으면 풀림 알림이 온다. 자동으로 롤백하지 않는다.
느려진 속도를 그대로 두면 열여섯 버전 뒤에 비교할 기준이 없어져 풀림 알림이 온다. 화면이 빨라진 것이 아니다. 그 뒤 다섯 버전 동안은 3초를 넘는
첫 접속만 알리고, 그다음부터 느려진 속도를 기준으로 비교한다.

1. 알림의 `버전 앞 → 뒤`로 두 커밋 사이의 변경을 본다. 앞 버전은 직전에 **잰** 버전이라 그사이 재지 않고 지나간 배포가 있을 수 있다.
2. `느린 API`에 적힌 경로를 `pnpm ops:speed`의 같은 operation과 비교한다. 거기서도 느려졌으면 서버나 DB의 문제이고, 그대로면 화면 쪽 코드나
   내려받는 양이 늘어난 것이다.
3. 고객이 겪을 만큼 느리면 롤백하는 PR을 병합한다. 병합이 곧 릴리스다(ADR 0081).

`첫 접속`이 앞 버전보다 느려지지 않았는데도 알림이 왔으면 3초 예산을 넘은 것이다. 자료가 늘어 천천히 느려진 화면이므로 새 버전만 의심하지 않는다.

### 재지 못했다는 알림

고객 화면이 느리다는 뜻이 아니다. 그 버전이 느려졌는지 모르는 상태다.

| 알림의 `까닭` | 뜻 | 할 일 |
|---|---|---|
| `no-sample` | 열어 볼 마감 전 공고가 없었다 | 연휴처럼 공고가 없는 때면 둔다. 아니면 수집이 멈췄는지 본다 |
| `no-page` | 화면은 열렸는데 셸의 본문 자리(`workspace-page`)가 없다 | 그 화면이 셸 밖으로 옮겨졌는지, 표지 이름이 바뀌었는지 보고 `body-done.js`를 고친다 |
| `no-tile` | 홈에서 펼칠 수 있는 칸을 찾지 못했거나 눌러도 펼쳐지지 않았다 | 점검 계정의 홈에 펼칠 칸이 있는지 본다. 펼침판의 속성이 바뀌었으면 `body-done.js`를 함께 고친다 |
| `no-recheck` | 한 번 느렸는데 다시 재지 못했다. 그사이 공고 목록이 바뀌어 자료의 양이 30% 넘게 다른 공고가 열린 때도 여기에 든다 | 같은 버전의 표에서 `느려짐 의심`인 화면을 직접 열어 본다 |

다음 버전에서 모두 재면 풀림 알림이 온다.

**켰는데 표가 없고 알림도 없으면** 로그에서 `speed_probe_skipped`를 찾는다. `eatbid-database-dataplane`에 토큰이 없어 재지 않고 건너뛴 것이다. 실패로 세지
않으므로 알림이 오지 않는다. 3절대로 토큰을 넣으면 다음 회차부터 잰다.

회차 자체가 실패했을 때는 `예약 작업 eatbid-speed-probe의 마지막 회차가 실패했습니다`라는 알림이 온다. 이것도 재지 못한 것이다. 파드 로그의 마지막 줄을
본다.

| 로그 | 할 일 |
|---|---|
| `점검 세션을 받지 못했다: 401·404·409` | 4절의 표 |
| `다른 화면으로 옮겨졌다` | 점검 계정으로 그 화면이 열리지 않는다. 화면의 주소나 로그인 조건이 바뀌었는지 본다 |
| `npm error` | npm registry에 연결하지 못했다. 다음 회차가 다시 받는다 |
| 마지막 줄 없이 끝남 | 20분 시한을 넘었거나(`바퀴` 줄의 시간이 1분을 넘으면 뼈대가 사라지지 않는 화면이 있다. 그 버전의 화면을 하나씩 열어 본다), 메모리 상한(1GiB)을 넘었거나, 노드에 자리가 없어 먼저 나갔다. `kubectl describe pod`의 까닭을 본다 |

결과 파일은 R2 `monitoring/prod/speed-probe.json`이고 최근 스무 회차가 들어 있다. 원본(`raw/`), 백업(`backup/`), Workflow 로그(`workflow-logs/`)와 다른
자리다. 지우면 처음부터 다시 쌓이고 열 회차 동안 알리지 않는다. 파일이 깨졌을 때도 같다. 다음 회차가 빈 기록으로 새로 시작하고 로그에
`speed_probe_history_reset`을 남긴다.

## 7. 업체 바꾸기와 끄기

**업체 바꾸기.** 뺄 번호의 `revoked_at`을 채우고 새 번호를 넣는다. `business_number`를 고쳐 쓰지 않는다. 점검 세션은 읽기 전용이라 화면에서는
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

**끄기.** 예약을 `suspend: true`로 바꾸는 커밋이 먼저다. 세션까지 끄려면 이어서 Infisical 두 곳에서
`EATBID_SPEED_PROBE_TOKEN`을 지우고 서버를 다시 시작한다. 이미 내준 세션도 10분이 지나면 쓸 수 없다. 계정은 지우지 않아도 된다.

**서버를 점검 계정이 생기기 전 버전으로 롤백할 때는 점검 계정의 번호를 먼저 모두 뺀다.** 이전 버전은 계정의 종류를 몰라 점검 계정을 고객으로
읽는다. 위의 첫 문장으로 번호를 빼면 고객의 번호나 값에는 영향을 주지 않는다. 고객 목록에는 `화면 속도 점검` 계정이 한 줄 보인다.
