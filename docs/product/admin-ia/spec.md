---
id: PRODUCT-ADMIN-IA-SPEC
status: draft
canonical_for: none
last_reviewed: 2026-12-10
review_trigger: admin-ia-implementation-start
---

# 어드민 정보 구조 명세 초안 — 화면·API·데이터와 구현 순서 (#558)

[`README.md`](README.md)의 결정을 구현 issue로 쪼갤 수 있게 화면·API·데이터 초안으로 옮긴다. 확정은 [ADR 0094](../../adr/0094-operator-tasks-derived-and-operator-records-append-only.md)와
[PDR-0015](../decisions/0015-admin-scope-for-sales-start.md)가 Accepted가 된 뒤 각 구현 issue에서 한다. 이름(operationId·표·열)은 초안이고, 계약은 `packages/contracts`,
DDL은 Drizzle이 권위다(AGENTS 10·19).

## 1. 화면

### 1.1 운영 틀

- `nav-config.ts` `adminMenu`의 묶음 `운영` 아래 순서: `할 일`(icon `inbox` 계열) · `고객` · `업체` · `중복 투찰` · `설정`. 화면이 생기는 변경이 한 줄씩 더한다.
- 위 머리에 보이는 검색 칸(`고객·업체 찾기`, Ctrl K로도 열림). 메뉴 묶음 + `고객·업체 찾기` 묶음. 두 글자 이상이면 서버에 묻는다(§2).
  사업자번호·상호·고객 이름·로그인 메일·입금자·전화번호를 받는다. 결과 줄은 `청솔푸드 · 고객 12 · 194-**` / `[상호] · 업체 · 김해시`. 상호가 먼저다.
- 메뉴 옆 수 배지는 두지 않는다. 할 일 수는 할 일 화면 묶음 머리에만 있다.

### 1.2 할 일 `/admin`

- 머리: `할 일`과 계산 시각(`12-10 08:02 기준`). 새로 고침 단추는 두지 않는다(화면을 다시 열면 다시 읽는다).
- 본문: 종류 묶음(README §5.1 표 순서). 모든 묶음이 같은 shadcn Table 44px 줄이다(카드 격자 없음). 휴대폰 390px에서는 카드.
- 칸: `대상`(상호 먼저, 고객 번호 또는 `업체` 뒤) · `내용`(같은 사업자번호 고객·함께 넣은 고객·만료일·사업장 상태) · `마지막 연락`(`12-10 · 전화`, 없으면 `–`) · `때`(`오늘`·`3시간 전`·`만료 2일 지남`처럼 무엇의 때인지 붙임).
  줄 전체가 가는 곳 링크다.
- 묶음 머리 `새 고객 3`. 그 종류가 상한(50)을 넘으면 머리 수가 링크가 되어 그 종류 전체 목록(`/admin?kind=`)을 연다.
- 새 고객 줄의 함께 넣은 고객 칸은 README §5.2의 표시 넷 중 하나다.
- 빈 화면: `할 일 없음`. 읽기 실패: `ReadFailure`(shared/ui/empty-state).
- 고객 목록 위의 `지역 정할 사업장 N곳` 띠는 `할 일`이 생기면 그 묶음으로 옮기고 목록에서 지운다(같은 목록을 두 곳에 두지 않는다).

### 1.3 고객 화면 연락 기록 판

- 위치: 고객 화면 왼쪽 칸, 변경 이력 위. 휴대폰은 admin-area §6 순서에서 변경 이력 앞.
- 입력: `연락 방법` Select(`전화` · `문자·카톡` · `메모`, 필수) · Textarea(1,000자) · `다시 연락할 날`(Calendar, 지금 값이 미리 채워짐, 비우기 가능) · `남기기`(LoadingButton).
  남기면 기록 한 줄과, 날이 바뀌었을 때만 다시 연락할 날 변경 한 줄이 같은 거래로 들어간다. 날을 그대로 두면 다시 연락은 그대로다. 실패하면 판 안에 `남기지 못했어요`.
- 줄: `12-10 14:20 · 전화 · 값이 안 뜬다고 하심. 확장 로그인 계정이 다름 · 운영자`. 날짜 변경은 같은 줄 끝에 `다시 연락 12-12`. 줄 끝 `가리기`(접근 이름에 그 줄의 시각·연락 방법). 가린 줄은 `가린 기록 N`(`aria-expanded`)으로 펼친다.
  가리기는 글만 감추고 다시 연락할 날은 바꾸지 않는다.
- 고객 머리 전화번호 옆에, 사업장 업체에 운영자가 적은 영업 전화번호가 있으면 `영업 때 적은 번호 055-…`로 함께 보인다.
- 사업장 줄: 업체에 남긴 연락 기록이 있으면 `업체 연락 기록 2` 링크. 함께 넣은 고객이 있으면 README §5.2의 꼴(`오뚜기축산 · 이용 중 · 지난 12달 41건 / 이 업체 투찰 212건 · 마지막 12-08`)과 건수 링크.

### 1.4 업체 한 곳 `/admin/firms/[supplierPartyId]`

- 들어오는 길: 위 머리 검색, 할 일 다시 연락 줄, 고객 화면 사업장 줄, `영업 중 업체` 목록, (나중에) 전국 업체 목록.
- 왼쪽(넓은 칸): 처음에는 업체 장부 `getOperatorFirmLedger`의 최근 투찰 공고 표. 머리 링크는 `성적 보기` 하나, `값 보기`·업체 점검은 판 아래 보조 링크. #554 업체 상세가 생기면 본문을 바꾼다.
- 오른쪽 운영 판:
  - 판 제목은 업체가 고객이면 `우리 고객`(`청솔푸드 · 고객 12 · 이용 중 · 만료일 2027-03-08` 링크), 아니면 `같은 공고에 넣은 우리 고객`(README §5.2 꼴).
  - `영업`: 라디오 `연락 전 · 연락함 · 영업 안 함` + `영업 안 함`이면 사유 한 줄(필수) + 다시 연락할 날. 저장 단추 하나. 바꾼 기록은 판 아래 `영업 기록 N`.
  - `전화번호`: 운영자가 적는 칸, 저장·비우기. 이력 없이 현재값만(§3). #553 연락처 PDR이 모은 연락처가 생기면 글자로만 함께 보인다. 전화 걸기·문자·메일 단추는 없다.
  - `연락 기록`: 고객 연락 기록과 같은 모양, 대상만 업체. 입력 줄의 다시 연락할 날은 영업 칸의 날과 같은 값이다(어느 쪽에서 바꿔도 영업 기록 한 줄).

### 1.5 업체 `/admin/firms`

- **첫 꼴(#553 전): `영업 중 업체`.** 영업 칸을 한 번이라도 적은 업체만 보이는 표. 칸 `상호` · `단계` · `다시 연락`(지났으면 주의 색 `12-08 지남`) · `마지막 연락` · `우리 고객`.
  거르기(주소에 남김): 단계 `전체 · 연락함 · 영업 안 함`, `다시 연락할 날 지남`, `다시 연락할 날 없음`. 기본 정렬은 다시 연락할 날 가까운 순, 없으면 마지막 연락 오래된 순.
- **#553 뒤: 전국 업체 목록.** #553 map-design D7의 목록·지도 화면에 칸 `우리 고객`(고객 이름 · `함께 넣은 고객 N곳` · `–`) · `영업` · `다시 연락`을 더하고,
  거르기 `연락 전`·`함께 넣은 고객 없음만`을 더한다. `영업 중 업체`는 이 목록의 거르기 하나(`영업 칸 적은 업체만`)로 들어간다. 정렬은 #553 기본을 따른다.
- 표 caption에 issue 번호를 쓰지 않는다. 열 구성(예: 개찰 순위 열)은 #553 소유다.

## 2. API 초안(운영 계약 family `operator`)

모두 `OperatorGuard` 아래, 기존 `operatorProblems`를 쓴다. 쓰기는 Origin 검사와 세션의 principal을 처리자로 남긴다.

| operationId(초안) | method·semantic path | 입력 | 출력 요지 |
|---|---|---|---|
| `listOperatorTasks` | GET `operator/tasks` | `kind`(없으면 전 종류) | `groups[]`(kind, count, items[]) · `asOf`. 종류를 고르지 않으면 종류마다 50줄, 고르면 그 종류 전체(쪽 나눔) |
| `listOperatorNotes` | GET `operator/notes?subject=workspace:{id}` 또는 `supplier-party:{id}` | 대상, `includeRetracted` | 기록 줄(noteId, channel, body, writtenAt, writtenBy, retractedAt?)과 다시 연락할 날 변경 줄을 시각순으로 |
| `addOperatorNote` | POST `operator/notes` | 대상, channel(`phone`·`message`·`memo`), body(1~1,000자), nextContactOn(PlainDate·없음·안 바꿈), requestId | 만든 줄 + 지금 다시 연락할 날 |
| `retractOperatorNote` | POST `operator/notes/{noteId}/retraction` | 없음 | 가린 줄 |
| `getOperatorProspect` | GET `operator/firms/{supplierPartyId}/prospect` | 없음 | 지금 영업 칸(stage?, nextContactOn?, reason?) + 전화번호(phone?) + 기록 |
| `setOperatorProspect` | PUT `operator/firms/{supplierPartyId}/prospect` | stage(`contacted`·`declined`·없음=연락 전), nextContactOn(PlainDate·없음), reason(declined면 필수) | 새 지금 값 |
| `setOperatorFirmPhone` | PUT·DELETE `operator/firms/{supplierPartyId}/phone` | phone(숫자·하이픈 20자까지) | 지금 값 |
| `listOperatorProspects` | GET `operator/prospects` | 단계·다시 연락 거르기·쪽 | 영업 칸을 적은 업체 줄 |
| `listOperatorSharedAttempts` | GET `operator/firms/{supplierPartyId}/shared-attempts?workspace={id}` | 대상 업체, 상대 고객 | 지난 12달 함께 넣은 공고(개찰일·기관·공고 링크) |
| `searchOperatorCustomers` | GET `operator/customer-search?q=` | q(2~40자) | 고객 후보 최대 10(사업자번호·상호·고객 이름·로그인 메일·입금자·전화번호). 업체 후보는 이미 있는 `searchOperatorFirms`를 함께 부른다 |
| (#553) `listOperatorFirmDirectory` | GET `operator/firm-directory` | 지역·거르기·쪽 | #553 열 + `ourCustomer` · `prospect` 칸 |

- 대상 `subject`는 숫자 ID 둘 중 하나다(AGENTS 2). 이름·사업자번호로 가리키지 않는다.
- 날짜는 `PlainDate` 텍스트, 시각은 `instantTextSchema`다(AGENTS 15).
- 응답 key를 기존 응답에 더할 때는 opt-in query로 한다(배포 중 옛 web이 strictObject로 깨지는 함정).
- 할 일 응답은 종류마다 그 사실을 소유한 모듈의 읽기 port를 부르고, 할 일 use case는 묶기만 한다. 종류별 소유와 고객 목록 칩과의 관계는 §3 `할 일 종류의 정의`가 정한다.

## 3. 데이터 초안(`app` 스키마)

ADR 0094 결정 2·3. 기록 표는 추가 전용이고 행을 지우지 않는다. 전화번호만 현재값 표다(지울 수 있어야 한다).

```text
app.operator_note                      -- 연락 기록(고객·업체)
  operator_note_id   bigint identity pk
  workspace_id       bigint null   -- 고객 대상
  supplier_party_id  bigint null   -- 업체 대상(core.supplier_party, FK 없이 번호 참조 — 기존 app 표와 같은 방식)
  channel            text  check in ('phone','message','memo')   -- 연락 방법
  body               text  check 1..1000자
  written_by         bigint not null -- principal
  written_at         timestamptz not null
  request_id         uuid unique     -- 다시 보내도 한 줄
  retracted_at       timestamptz null
  retracted_by       bigint null
  check (workspace_id is null) <> (supplier_party_id is null)   -- 대상은 정확히 하나
  index (workspace_id, operator_note_id desc), (supplier_party_id, operator_note_id desc)

app.customer_follow_up_change          -- 고객 다시 연락할 날
  customer_follow_up_change_id bigint identity pk
  workspace_id       bigint not null
  next_contact_on    date null       -- KST 날짜, null = 비움
  changed_by         bigint not null
  changed_at         timestamptz not null
  index (workspace_id, customer_follow_up_change_id desc)
  -- 지금 값 = 고객마다 가장 큰 id 줄

app.sales_prospect_change              -- 업체 영업 칸
  sales_prospect_change_id bigint identity pk
  supplier_party_id  bigint not null
  stage              text null check in ('contacted','declined')  -- null = 연락 전
  next_contact_on    date null       -- KST 날짜
  reason             text null       -- declined면 필수
  changed_by         bigint not null
  changed_at         timestamptz not null
  index (supplier_party_id, sales_prospect_change_id desc)
  -- 지금 값 = 업체마다 가장 큰 id 줄(ADR 0065처럼 순서는 id)

app.operator_firm_phone                -- 운영자가 적은 업체 전화번호(현재값)
  supplier_party_id  bigint pk
  phone              text not null check 숫자·하이픈 20자까지
  set_by             bigint not null
  set_at             timestamptz not null
  -- 비우면 행을 지운다(app.workspace_contact_phone과 같은 정책: 남기면 개인정보만 는다)
```

- 연락 기록 글·업체 전화번호는 운영자 화면에만 보이고 텔레그램·로그·외부 알림·고객 화면·공개 API에 싣지 않는다(admin-area §9.2와 같은 규칙). 보존·파기는 #567과 #553 연락처 PDR이 정한다.
- 기록 글 검색은 고객 목록 검색(`listOperatorCustomers` q)에 `operator_note.body`를 더한다. 수백 곳 규모에서 `ilike`로 시작하고 느려지면 그때 잰다.
- **고객 ↔ 업체 잇기**는 지금 고객 화면과 같은 경로 하나다: 등록 사업장의 사업자번호를 `core` 업체 사업자번호와 정확히 대조한다(`registered-business-queries.ts`의 `readBusinesses`).
  연결 계정 표(`business_number_link`)는 판정에서 빠졌으므로(#473) 쓰지 않는다. 대조 결과가 둘 이상(`eaT 업체가 둘`)이면 그 사업장은 업체가 정해지지 않은 것으로 다룬다.

**할 일 종류의 정의.** 고객 목록 칩과 판정을 공유하는 것은 새 고객 하나다. 나머지는 같은 사실을 읽되 단위·창이 칩과 다르고, 할 일 쪽 정의를 따로 둔다(칩의 뜻은 바꾸지 않는다).

| 종류 | 소유 모듈 | 단위 | 정의(읽을 때) | 칩과 관계 | 정렬·상한 |
|---|---|---|---|---|---|
| 새 고객 | `account` | 고객 | 사업장 등록 이력 있음(뺀 사업장 포함, `operator-event-queries.ts`의 새 고객 알림과 같은 기준) ∧ 이용권 이력 없음 ∧ `새 고객에서 빼기` 안 함 | `new` 칩과 같은 함수(순서 1이 칩도 이 정의로 바꿈) | 등록 시각 오래된 순 |
| 만료 7일 전 | `entitlement` | 고객 | 이용 중 ∧ 지금 기간의 끝(해지했으면 해지일)이 오늘~7일 ∧ 뒤 기간 없음 ∧ 해지 안 함 | `ending` 칩(`max(ends_at)`만 봄)과 다름 — 해지한 고객은 할 일에 없다 | 만료일 가까운 순 |
| 만료 뒤 연장 안 함 | `entitlement` | 고객 | 마지막 기간이 끝난 지 0~14일(KST) ∧ 뒤 기간 없음 ∧ 해지로 끝나지 않음 | `expired` 칩(기간·해지 무관)의 부분 | 만료일 최근 순 |
| 값 못 받는 사업장 | `account` | 사업장 | 이용권이 살아 있는 고객의 사업장 중 `eaT 업체가 둘`, 또는 넣을 지역을 정했는데 `투찰 기록에서 아직 못 찾음`인 것 | `no-value` 칩(고객 단위, 기간 없음)과 다름. 지역 미정인 `못 찾음` 사업장은 이 묶음이 아니라 지역 정할 사업장에만 | 사업장 등록 시각 오래된 순 |
| 지역 정할 사업장 | `procurement` | 사업장 | 넣을 지역 `정하지 않음` ∧ 고객이 이용권이 살아 있거나 새 고객 ∧ 업체가 하나로 정해짐(`eaT 업체가 둘`이면 값 못 받는 사업장에만) | 지금 목록 위 띠를 대신함. `listUnset`이 모든 계정을 읽고 정확한 수를 주지 않으므로 port를 고침 | 사업장 등록 시각 오래된 순 |
| 다시 연락 | 운영 기록 | 고객·업체 | 고객: `customer_follow_up_change` 지금 값 ≤ 오늘. 업체: `sales_prospect_change` 지금 값의 날 ≤ 오늘 ∧ 단계가 `declined` 아님 ∧ 그 업체가 이용권이 살아 있는 고객의 사업장 업체가 아님(위 잇기 경로) | 칩 없음 | 날짜 최근 순(오늘이 맨 위) |
| 사업장 등록 전 | `account` | 고객 | 가입 0~14일 ∧ 사업장 등록 이력 없음 | 칩 없음 | 가입 시각 최근 순 |

- 종류별 `count`는 정확히 센다. 종류를 고르지 않은 응답은 정렬 순 앞 50줄만 싣고, 머리 수 링크가 그 종류 전체를 쪽 나눔으로 연다. 기준 시각 `asOf`를 함께 낸다(AGENTS 7).
- **넣을 지역을 정한 시각**은 넣을 지역 변경 이력(순서 1)이 생긴 뒤 그 이력에서 읽는다. 통째 교체 때마다 다시 매겨지는 `set_at`으로 "정한 지 며칠"을 재지 않는다.

**함께 넣은 고객**(README §5.2)

- 세는 고객: 이용권이 살아 있는 고객, 마지막 기간이 끝난 지 14일 안인 고객(`만료 뒤 연장 안 함`과 같은 창), 새 고객. 대상 고객 자신만 뺀다. 운영자 쪽 계정도 고객과 똑같이 센다(ADR 0089 결정 3).
- 세는 쌍: 대상 사업장 업체 A와 세는 고객의 사업장 업체 B가 **다른 업체**(`supplier_party_id`가 다름)일 때만. 같은 업체가 두 계정에 있는 것은 `같은 사업자번호 고객`이 보이고 여기서는 세지 않는다(ADR 0089 결정 5).
- 수: 지난 12달(개찰 시각 KST 기준) A와 B가 모두 투찰한 `AuctionAttempt`의 `count(distinct auction_attempt_id)`. 투찰은 개정본마다 한 줄이라 distinct가 필요하다. 투찰 취소 행(`withdrawal_code_value_id` 있음)과 개찰 시각이 빈 시도는 뺀다.
- 함께 보이는 값: B가 속한 고객 이름·이용권 상태, A의 지난 12달 투찰 공고 수(분모), 마지막으로 함께 넣은 개찰일. 공고 목록은 `listOperatorSharedAttempts`.
- A가 지난 12달 투찰 기록이 없으면: 운영자가 정한 넣을 지역 코드와 정확히 같은 참가제한지역으로 열린 지난 12달 공고 중 세는 고객이 넣은 공고 수(AGENTS 6). 이 값은 `넣을 지역 기준`이라고 표시한다.
- 넣을 지역도 없거나 업체가 둘이면 셀 수 없음이다. 0과 다른 값으로 낸다.
- 모두 서버가 읽을 때 센다. 세는 고객이 `app` 이용권 상태라 mart에 미리 실으면 dataplane에 `app` 권한이 필요하고 이용권이 바뀌어도 다음 빌드까지 옛 값이 남는다. 전국 업체 목록 칸은 쪽(50줄)마다 그 줄 업체만 센다.

## 4. 구현 issue 순서

새 기능 멈춤이 풀리고 ADR 0094·PDR-0015가 Accepted가 된 뒤의 순서다.

| 순서 | 일 | 선행 | 크기 | 파일이 겹치는 곳 |
|---|---|---|---|---|
| 1 | `새 고객에서 빼기`(admin-area §5) + 새 고객 판정 하나로(§3) + 사업장 빼기·넣을 지역 변경에 처리자·시각 이력(각 소유 표에 추가 전용). 텔레그램 글과 화면의 `같은 번호`를 `같은 사업자번호`로 맞춤 | 없음 | 중 | 고객 목록·고객 화면 |
| 2 | 연락 기록 표·고객 다시 연락 표·API, 고객 화면 연락 기록 판, 고객 검색에 기록 글. `domain-and-data.md`에 새 표 반영 | 없음 | 중 | 고객 화면(1과 순서대로) |
| 3 | 할 일 `/admin` + `listOperatorTasks`(§3 표의 일곱 종류, 업체 다시 연락은 5 뒤에 더함), 목록 위 지역 띠 옮기기, `/admin` 넘김 지우기, `listUnset` port 고침 | 1, 2 | 중 | 고객 목록 |
| 4 | 함께 넣은 고객(할 일 새 고객 줄·고객 화면 사업장 줄·`listOperatorSharedAttempts`) | 3 | 중 | 할 일·고객 화면 |
| 5 | 영업 칸 표·전화번호 표·API + 업체 한 곳 `/admin/firms/[id]` 운영 판 + `영업 중 업체` 목록 + 위 머리 검색(고객·업체 찾기, 입금자·전화번호 포함) | 2, README §8 질문 2 답 | 중 | 새 화면·운영 틀 |
| 6 | 할 일에 업체 다시 연락 종류 더하기 | 3, 5 | 소 | 할 일 |
| 7 | 전국 업체 목록 `/admin/firms`(#553 구현 순서 12) + 우리 고객·영업 칸·거르기 | 5, #553 순서 10 | 중 | 업체 화면 |
| 8 | 중복 투찰 `/admin/overlap`(admin-area §8, 별도 issue가 있으면 그쪽) | 없음 | 중 | 새 화면 |

- 1·2와 8은 파일이 겹치지 않아 따로 갈 수 있다. 5는 할 일(3)을 기다리지 않는다 — 영업 첫 주에 업체 한 곳에 적을 자리와 들어갈 길(검색)이 함께 있어야 한다.
- **8(중복 투찰)은 4와 같은 때 끝낸다.** 함께 넣어 온 업체를 고객으로 받는 순간부터 실제 겹침을 재야 하기 때문이다.
- README §8 질문 2가 "수첩"이면 5에서 영업 칸·전화번호·영업 중 업체를 빼고 위 머리 검색만 남기며, 6은 하지 않는다. 7의 업체 목록(보기만)은 #553 순서대로 간다.
- #559가 입금 장부를 정하면 할 일에 `입금 대기` 종류와 `입금` 메뉴를 더하는 issue를 그쪽 순서에 넣는다. #560이 어드민 안 문의를 정하면 `문의` 종류도 같다.
  그 전까지 입금 금액은 이용권 쓰기의 메모에 적는다(운영 규칙).
- 시장 자리 API·`/seats` 정리는 ADR 0089 Consequences 쪽 정리 issue가 맡는다(이 순서에 넣지 않는다).
- **구현과 리뷰는 다른 세션이 맡는다.** 순서마다 구현 세션 하나가 쓰고, 그 코드를 쓰지 않은 리뷰어 둘이 본다. 하나는 반증 리뷰, 하나는 사장님 실사용 관점 리뷰다.
  리뷰어에게는 이 명세·issue acceptance·변경분만 주고 "왜 틀렸는지 찾아라"로 맡긴다. 결론이나 통과 요청은 주지 않는다. 고친 결과는 처음 본 리뷰어가 아니라 새 리뷰어가 다시 본다.
  화면 순서(3·4·5·7·8)의 시안·화면 대조는 디자이너 에이전트가 따로 맡는다.

## 5. 검증 기준(구현 issue에 옮길 것)

- 할 일: 이용권을 발급한 고객은 다음 읽기에서 새 고객 묶음에 없다. 넣을 지역을 정한 사업장은 지역 미정 묶음에 없다. 새 고객 묶음 수는 `new` 칩 수와 같다.
  해지한 고객은 만료 7일 전·만료 뒤 연장 안 함에 없다. 만료된 지 14일 안에 연장하지 않은 고객은 `만료 뒤 연장 안 함`에 있다.
  `영업 안 함` 업체와 이용 중 고객이 된 업체는 업체 다시 연락에 없다. 다시 연락은 상한을 넘어도 오늘 줄이 잘리지 않는다.
- 다시 연락할 날: 날을 그대로 두고 기록을 남기면 다시 연락이 그대로다. 기록을 가려도 다시 연락할 날이 바뀌지 않는다.
- 함께 넣은 고객: 시도 전체 공고에서 함께 넣은 업체도 센다. 같은 업체가 두 계정에 있으면 세지 않는다. 투찰이 개정본 여럿이어도 공고 하나는 한 건이다.
  투찰 기록도 넣을 지역도 없는 사업장은 0이 아니라 셀 수 없음이다. 만료 14일 안 고객도 센다. 한 고객 안 사업장끼리는 세지 않는다.
- 연락 기록: 같은 requestId 두 번이면 한 줄. 가린 줄은 기본 목록에 없고 `가린 기록`에 처리자·시각과 함께 있다. 운영자가 아니면 403.
- 영업 칸: `영업 안 함`인데 사유가 없으면 400. 다시 연락할 날이 오늘이면 할 일에 나온다. 기록은 바뀔 때마다 한 줄씩 는다. 전화번호를 비우면 행이 없다.
- 화면 글: 새 말(`할 일` · `연락 기록` · `연락 방법` · `가리기` · `가린 기록` · `영업` · `연락 전` · `연락함` · `영업 안 함` · `다시 연락할 날` · `마지막 연락` ·
  `함께 넣은 고객` · `넣을 지역 기준` · `지역 정하면 셈` · `만료 뒤 연장 안 함` · `사업장 등록 전` · `영업 중 업체` · `같은 공고에 넣은 우리 고객`)은 그 화면을 만드는 PR이 ui-words에 등록한다(ui-words 머리 규칙).
  `승인 대기`·`신규`·`거두기`·`자리 배정`을 쓰지 않는다.
