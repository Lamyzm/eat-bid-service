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
  `할 일`(`/admin`)은 정확히 그 주소일 때만 켜진다(지금 메뉴 강조는 앞부분 일치라 그대로 두면 모든 운영 화면에서 켜진다).
- 위 머리에 보이는 검색 칸(`고객·업체 찾기`, Ctrl K로도 열림). 두 글자 이상이면 서버에 묻는다(§2).
  고객은 사업자번호·상호·고객 이름·로그인 메일·입금자·전화번호·연락 기록 글로, 업체는 상호·사업자번호·운영자가 적은 전화번호로 찾는다.
  결과 줄은 `청솔푸드 · 고객 12 · 194-**` / `[상호] · 업체 · 김해시`. 상호가 먼저다.
- 메뉴 옆 수 배지는 두지 않는다. 할 일 수는 할 일 화면 묶음 머리에만 있다.

### 1.2 할 일 `/admin`

- 머리: `할 일`과 계산 시각(`12-10 08:02 기준`). 새로 고침 단추는 두지 않는다(화면을 다시 열면 다시 읽는다).
- 본문: 종류 묶음(README §5.1 표 순서). 모든 묶음이 같은 shadcn Table 44px 줄이다(카드 격자 없음). 휴대폰 390px에서는 카드.
- 칸: `대상`(상호 먼저, 고객 번호 또는 `업체` 뒤) · `내용` · `마지막 연락`(`12-10 · 전화`, 없으면 `–`) · `날짜`(`등록 12-10 08:00`·`만료 12-15`·`다시 연락 12-08 · 2일 지남`처럼 무엇의 날짜인지 붙임). 줄 전체가 링크다.
- 새 고객 줄의 `내용`: `같은 사업자번호 고객 1곳` · 함께 넣은 고객 중 가장 많이 겹친 한 곳(`오뚜기축산 41건 · 오뚜기 투찰의 68%`)과 나머지 수(`외 1곳`). 셀 수 없으면 `함께 넣은 공고 · 지역 정한 뒤`.
- 묶음 머리 `새 고객 3`. 머리 수는 언제나 그 종류 전체 목록(`/admin?kind=`)을 여는 링크다. 묶음 줄은 50줄까지.
- 빈 화면: `할 일 없음`. 읽기 실패: `ReadFailure`(shared/ui/empty-state).
- 고객 목록 위의 `지역 정할 사업장 N곳` 띠는 `할 일`이 생기면 그 묶음으로 옮기고 목록에서 지운다(같은 목록을 두 곳에 두지 않는다).

### 1.3 연락 기록 판(고객 화면·업체 한 곳 화면 같은 판)

- 위치: 고객 화면 왼쪽 칸 변경 이력 위, 업체 한 곳 화면 오른쪽 운영 판. 휴대폰은 admin-area §6 순서에서 변경 이력 앞.
- 입력 한 줄: `연락 방법` Select(`전화` · `문자·카톡` · `메모`, 필수) · Textarea(1,000자) · `다시 연락할 날`(Calendar, 비우기 가능) · `남기기`(LoadingButton).
  - 다시 연락할 날 칸의 처음 값: 지금 값이 오늘보다 뒤면 그 값, 오늘이거나 지났으면 빈 칸(옆에 `잡혀 있던 날 12-08` 글자). 그래서 잡힌 날에 연락하고 남기면 다시 연락이 풀리고, 미래 약속은 기록 하나로 사라지지 않는다.
  - 남기면 기록 한 줄과, 날이 바뀌었을 때만 다시 연락할 날 변경 한 줄이 같은 거래로 들어간다. 실패하면 판 안에 `남기지 못했어요`.
- 줄: `12-10 14:20 · 전화 · 값이 안 뜬다고 하심. 확장 로그인 계정이 다름 · 다시 연락 12-12 · 운영자`. 줄 끝 `가리기`(접근 이름에 그 줄의 시각·연락 방법). 가린 줄은 `가린 기록 N`(`aria-expanded`)으로 펼친다. 가리기는 글만 감추고 다시 연락할 날은 바꾸지 않는다.
- 고객 화면 머리 전화번호 옆에, 사업장 업체에 운영자가 적은 영업 전화번호가 있으면 `영업 때 적은 번호 055-…`.
- 고객 화면의 `마지막 연락`과 다시 연락할 날은 고객 기록과 그 고객 쪽 업체(§3) 기록을 합쳐 읽는다.
- 고객 화면 사업장 줄: 그 업체에 고객이 되기 전 남긴 연락 기록이 있으면 `업체 연락 기록 2`(읽기만, 업체 화면으로). 함께 넣은 고객은 README §5.2 꼴.

### 1.4 업체 한 곳 `/admin/firms/[supplierPartyId]`

- 들어오는 길: 위 머리 검색, 할 일 다시 연락 줄, `업체` 목록, 고객 화면 사업장 줄.
- 왼쪽(넓은 칸): 업체 장부 `getOperatorFirmLedger`의 최근 투찰 공고 표(값은 기초금액 대비 %). 머리 링크는 `성적 보기` 하나. `이 업체 값 보기`·업체 점검은 판 아래 보조 링크. #554 업체 상세가 생기면 본문을 바꾼다.
- 오른쪽 운영 판은 업체가 고객 쪽 업체(§3)인지로 갈린다.
  - **고객 쪽이면**: `우리 고객` 판(`청솔푸드 · 고객 12 · 이용 중 · 만료일 2027-03-08` 링크)과 `고객 화면에서 연락 기록 남기기` 링크. 영업 판·다시 연락할 날 입력은 없다(고객의 연락은 고객 화면 하나에서). 고객이 되기 전 이 업체에 남긴 기록은 읽기만 보인다.
  - **아니면**:
    - `함께 넣은 고객` 판(README §5.2 꼴).
    - `연락 기록` 판(§1.3, 대상 업체). 다시 연락할 날은 여기서만 적는다.
    - `영업 안 함` 판: 꺼짐/켜짐 하나와 켤 때 사유 한 줄(필수). 바꾼 기록이 판 아래.
    - `전화번호`: 운영자가 적는 칸, 저장·비우기. 이력 없이 현재값만(§3). 첫 꼴에서는 운영자가 공개된 사업장 정보에서 찾아 적고, 칸 옆에 `상호 · 시군구` 지도 검색 링크(새 창)를 둔다. #553 연락처 PDR이 모은 연락처가 생기면 글자로만 함께 보인다. 전화 걸기·문자·메일 단추는 없다.
- 업체 점검 대상(`app.value_check_target`)에 들어 있으면 그 사유를 운영 판에 한 줄로 보인다(쓰기는 지금처럼 업체 점검 화면에서).

### 1.5 업체 `/admin/firms`

- **첫 꼴(#553 전)**: 위에 참가제한지역 고르기(eaT 참가제한지역 코드, 기본은 고른 적 있는 마지막 지역)와 거르기, 아래 업체 표.
  - 고른 지역 코드와 **정확히 같은** 공고에 지난 12달 투찰한 업체를 투찰 공고 많은 순으로 보인다(AGENTS 6, 시도 전체 공고는 시도 전체 코드를 골랐을 때만).
  - 칸: `상호` · `고른 지역 지난 12달 투찰` · `함께 넣은 고객`(수, `–`) · `우리 고객`(고객 쪽 업체면 고객 이름) · `마지막 연락` · `다시 연락할 날`(지났으면 주의 색 `12-08 지남`) · `영업 안 함` · `전화번호`(없으면 `번호 없음`).
  - 지역 이름은 `경상남도 김해시`처럼 시도부터 쓴다.
  - 거르기(주소에 남김): `연락한 업체만` · `다시 연락할 날 지남` · `고객 빼기` · `함께 넣은 고객 없음만` · `영업 안 함 빼기`(기본 켬). 상호 검색 칸.
  - 지역을 고르지 않고 `연락한 업체만`을 켜면 지역 무관하게 연락 기록이 있는 업체 전체를 마지막 연락 최근 순으로(지난주 연락한 곳 다시 보기).
- **#553 뒤**: 지역 고르기·표가 #553 map-design D7 목록(열·기간·지도·연락처는 #553 소유)으로 바뀌고, 위 칸·거르기는 그 목록에 얹힌다. 개찰 순위 같은 열 구성은 #553이 정한다.
- 표 caption에 issue 번호를 쓰지 않는다.

## 2. API 초안(운영 계약 family `operator`)

모두 `OperatorGuard` 아래, 기존 `operatorProblems`를 쓴다. 쓰기는 Origin 검사와 세션의 principal을 처리자로 남긴다. 대상은 경로 매개변수 숫자 ID다(AGENTS 2 — 복합 문자열 식별자 없음).

| operationId(초안) | method·semantic path | 입력 | 출력 요지 |
|---|---|---|---|
| `listOperatorTasks` | GET `operator/tasks` | `kind`(없으면 전 종류), 쪽 | `groups[]`(kind, count, items[]) · `asOf`. 종류를 고르지 않으면 종류마다 50줄 |
| `listOperatorCustomerNotes` · `listOperatorFirmNotes` | GET `operator/customers/{workspaceId}/notes` · `operator/firms/{supplierPartyId}/notes` | `includeRetracted` | 기록 줄(noteId, channel, body, nextContactOn?, writtenAt, writtenBy, retractedAt?) + 지금 다시 연락할 날 |
| `addOperatorCustomerNote` · `addOperatorFirmNote` | POST 같은 경로 | channel(`phone`·`message`·`memo`), body(1~1,000자), nextContactOn(`keep` · `clear` · PlainDate), requestId | 만든 줄 + 지금 다시 연락할 날 |
| `retractOperatorNote` | POST `operator/notes/{noteId}/retraction` | 없음 | 가린 줄 |
| `setOperatorFirmDeclined` | PUT `operator/firms/{supplierPartyId}/declined` | declined(boolean), reason(켤 때 필수) | 지금 값 + 기록 |
| `setOperatorFirmPhone` · `clearOperatorFirmPhone` | PUT · DELETE `operator/firms/{supplierPartyId}/phone` | phone(숫자·하이픈 20자까지) / 없음 | 지금 값 |
| `listOperatorProspectFirms` | GET `operator/prospect-firms`(이미 있는 `searchOperatorFirms` GET `operator/firms?q=`와 겹치지 않게 따로) | 참가제한지역 code value id(없으면 `연락한 업체만` 필요), 거르기, q, 쪽 | §1.5 칸 |
| `listOperatorSharedAttempts` | GET `operator/customers/{workspaceId}/businesses/{businessId}/shared-attempts?with={workspaceId}` | 대상 사업장, 상대 고객 | 지난 12달 함께 넣은 공고(개찰일·기관·공고 링크)와 그 계산이 투찰 기준인지 넣을 지역 기준인지 |
| `searchOperatorCustomers` | GET `operator/customer-search?q=` | q(2~40자) | 고객 후보 최대 10. 업체 후보는 `searchOperatorFirms`(운영자가 적은 전화번호도 찾게 넓힘). 고객 쪽 업체는 고객 후보 줄 하나로 합친다 |
| (#553) `listOperatorFirmDirectory` | GET `operator/firm-directory` | 지역·거르기·쪽 | #553 열 + §1.5 칸. 이게 생기면 `listOperatorProspectFirms`를 대신한다 |

- 날짜는 `PlainDate` 텍스트, 시각은 `instantTextSchema`다(AGENTS 15). method마다 operationId가 따로다(AGENTS 19).
- 응답 key를 기존 응답에 더할 때는 opt-in query로 한다(배포 중 옛 web이 strictObject로 깨지는 함정).

## 3. 데이터 초안(`app` 스키마)

ADR 0094 결정 2·3. 기록 표는 추가 전용이다(고치지 않는다). 다만 #567이 정하는 보존 기간이 지나면 파기 작업이 행을 지운다 — 고치지 않음과 파기는 다른 규칙이다.
전화번호는 현재값 표다. 네 표는 `account` 모듈의 운영 하위(지금 `operator-*` 코드가 있는 곳)가 소유하고, 할 일 읽기 port도 거기서 다른 모듈의 판정 SQL 조각을 받아 쓴다.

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
  check (workspace_id is null) <> (supplier_party_id is null)
  index (workspace_id, operator_note_id desc), (supplier_party_id, operator_note_id desc)

app.operator_follow_up_change          -- 다시 연락할 날(고객·업체)
  operator_follow_up_change_id bigint identity pk
  workspace_id       bigint null
  supplier_party_id  bigint null
  next_contact_on    date null       -- KST 날짜, null = 비움
  operator_note_id   bigint null     -- 같은 거래로 남긴 기록
  changed_by         bigint not null
  changed_at         timestamptz not null
  check (workspace_id is null) <> (supplier_party_id is null)
  -- 지금 값 = 대상마다 가장 큰 id 줄

app.sales_decline_change               -- 업체 영업 안 함
  sales_decline_change_id bigint identity pk
  supplier_party_id  bigint not null
  declined           boolean not null
  reason             text null       -- declined면 필수, 1..200자
  changed_by         bigint not null
  changed_at         timestamptz not null
  -- 지금 값 = 업체마다 가장 큰 id 줄(ADR 0065처럼 순서는 id)

app.operator_firm_phone                -- 운영자가 적은 업체 전화번호(현재값)
  supplier_party_id  bigint pk
  phone              text not null check 숫자·하이픈 20자까지
  set_by             bigint not null
  set_at             timestamptz not null
  -- 비우면 행을 지운다(app.workspace_contact_phone과 같은 정책)
```

- `연락함`은 저장하지 않는다. 그 업체에 가리지 않은 연락 기록이 있으면 연락한 것이다. `마지막 연락`은 가장 큰 `operator_note_id` 줄이다(고객은 고객 쪽 업체 줄과 합쳐서). 가린 기록 글은 검색하지 않는다.
- 연락 기록 글·업체 전화번호는 운영자 화면에만 보이고 텔레그램·로그·외부 알림·고객 화면·공개 API에 싣지 않는다(admin-area §9.2와 같은 규칙).
- **고객 ↔ 업체 잇기**는 지금 고객 화면과 같은 경로 하나다: 등록 사업장의 사업자번호를 `core` 업체 사업자번호와 정확히 대조한다(`registered-business-queries.ts`의 `readBusinesses`).
  연결 계정 표(`business_number_link`)는 판정에서 빠졌으므로(#473) 쓰지 않는다. 대조가 하나가 아니면(못 찾음·둘) 그 사업장은 업체가 정해지지 않은 것이다.
- **이용권 이력 있음**은 취소되지 않았고 길이가 0이 아닌 이용권 기간 줄이 하나라도 있는 것이다(시작 전 해지로 빈 기간이 된 줄은 이력이 아니다).
  `시범`은 이용권 상태가 아니라 발급 사유다(ui-words). 화면의 상대 고객 상태는 `이용 중`·`만료 12-08`·`새 고객`이고, 사유가 시범이면 `이용 중 · 시범`.

**할 일 종류의 정의.** 고객 목록 칩과 판정 함수를 공유하는 것은 새 고객 하나다. 나머지는 같은 사실을 읽되 정의를 따로 두고 칩의 뜻은 바꾸지 않는다.
판정은 각 port의 SQL 안에서 끝난다(정확한 수와 50줄 상한을 지키려면 거르기를 SQL에 둬야 한다). 할 일 use case는 묶기만 한다.

| 종류 | 판정 SQL을 주는 모듈 | 단위 | 정의(읽을 때, 날짜는 KST) | 칩과 관계 | 정렬 |
|---|---|---|---|---|---|
| 새 고객 | `account` | 고객 | 사업장 등록 이력 있음(뺀 사업장 포함, `operator-event-queries.ts`의 새 고객 알림과 같은 기준) ∧ 이용권 이력 없음 ∧ `새 고객에서 빼기` 안 함 | `new` 칩과 같은 함수(순서 1이 칩·ui-words도 이 정의로) | 등록 시각 오래된 순 |
| 만료 7일 전 | `entitlement` | 고객 | 이용권이 살아 있음 ∧ 지금 기간이 끝나는 날(해지 예약이 있으면 그 날)이 오늘~7일 뒤 ∧ 그 뒤에 이어지는 기간 없음 | `ending` 칩(`max(ends_at)`만 봄)과 다를 수 있어, 묶음 머리 링크는 칩이 아니라 이 종류 전체 목록을 연다 | 끝나는 날 가까운 순 |
| 만료됨 | `entitlement` | 고객 | 마지막 기간이 끝난 지 1~14일 ∧ 그 뒤 기간 없음 | `expired` 칩의 부분(14일 창) | 끝난 날 오래된 순 |
| 지역 정할 사업장 | `procurement`(값 판정과 같은 넣을 지역 읽기) | 사업장 | 이용권이 살아 있거나 새 고객인 고객의 살아 있는 사업장 중 넣을 지역이 `정하지 않음`. 값 판정(`businessValueFor`, #533 ④)에서 값을 못 받는 경우 중 운영자가 손쓸 수 있는 것이다. 규칙 표 자리 수 때문에 넷째 사업장부터 값이 없는 경우는 #557 | `no-value` 칩과 대상이 다르다. 칩은 이 설계에서 바꾸지 않는다. `listUnset`이 모든 계정을 읽고 정확한 수를 안 주므로 port를 고친다 | 사업장 등록 시각 오래된 순 |
| 다시 연락 | `account` 운영 하위 | 고객·업체 | 다시 연락할 날 지금 값 ≤ 오늘. 고객의 지금 값은 그 계정 줄과 그 고객 쪽 업체 줄을 합쳐 가장 큰 id 줄. 업체는 영업 안 함이 아니고 고객 쪽 업체가 아님 | 칩 없음 | 날짜 오래된 순(가장 오래 밀린 것이 맨 위) |

- **고객 쪽 업체**: 세는 고객(아래 `함께 넣은 고객`과 같은 집합 — 이용권이 살아 있음·마지막 기간이 끝난 지 14일 안·새 고객)의 살아 있는 사업장이 사업자번호 대조로 하나로 정해진 업체.
  - 고객 쪽 업체는 업체 화면에 다시 연락할 날 입력이 없고(§1.4), 그 업체 줄은 고객 줄과 합쳐 읽는다. 영업 때 잡아 둔 날이 고객이 되는 순간 사라지지 않는다.
  - 고객 쪽에서 벗어나면 업체 쪽 지금 값은 그 사업자번호를 등록한 사업장 중 가장 늦은 `registered_at` 뒤에 쓴 업체 줄만으로 정한다. 그 뒤 줄이 없으면 비어 있다. 옛 날은 지난 날로 되살아나지 않는다.
- 종류별 `count`는 정확히 센다. 종류를 고르지 않은 응답은 정렬 순 앞 50줄, 종류를 고르면 전체를 쪽 나눔으로 낸다. 기준 시각 `asOf`를 함께 낸다(AGENTS 7).
- 가입만 하고 사업장을 등록하지 않은 계정은 할 일에 넣지 않는다(연락할 번호가 없어 할 수 있는 일이 없다). 텔레그램 하루 묶음에 수만 더하는 것은 admin-area §9 쪽 일이다.

**함께 넣은 고객**(README §5.2)

- **공고 집합.** 사업장마다 지난 12달(개찰 시각 KST) 공고 집합을 같은 규칙으로 만든다.
  1. 업체가 하나로 정해졌고 그 업체의 투찰이 있으면: 그 업체가 투찰한 `AuctionAttempt`. (시도, 업체)마다 그 업체 줄 중 가장 나중 개정본(ADR 0065 `latestRevisionOrder`)으로 판정하고, 그 줄이 투찰 취소면 뺀다.
  2. 아니면(투찰 기록 없음·업체 못 찾음·업체 둘) 넣을 지역이 있으면: 그 참가제한지역 코드와 정확히 같은 코드로 열린 `AuctionAttempt`(AGENTS 6). `넣을 지역 기준`이다.
  3. 둘 다 없으면 셀 수 없음.
- **세는 고객**: 이용권이 살아 있는 고객, 마지막 기간이 끝난 지 14일 안인 고객, 새 고객. 대상 고객 자신만 뺀다. 사장님 쪽 계정도 같은 규칙으로 센다(두 계정이 한 집인지 판정할 근거가 데이터에 없다 — 운영자가 이름으로 알아본다).
- **세는 쌍**: 대상 사업장과 세는 고객의 사업장. 둘이 같은 업체(`supplier_party_id` 같음)면 세지 않는다 — `같은 사업자번호 고객`으로 따로 보인다(ADR 0089 결정 5). 한 고객 안 사업장끼리는 세지 않는다.
- **수**: 두 공고 집합의 교집합 크기. 한쪽이라도 2를 썼으면 `넣을 지역 기준`을 붙인다. 한쪽이라도 3이면 셀 수 없음(0과 다른 값).
- **함께 보이는 값**: 상대 고객 이름·상태, 교집합 수, 대상 쪽 집합 크기, 상대 쪽 집합 크기, 마지막으로 겹친 개찰일. 비율은 둘 다 보인다 — 이득을 잃는 쪽은 이미 돈을 내는 상대 고객이라 상대 쪽 비율이 판단의 주 재료다.
- 모두 서버가 읽을 때 센다. 세는 고객이 `app` 이용권 상태라 mart에 미리 실으면 dataplane에 `app` 권한이 필요하고 이용권이 바뀌어도 다음 빌드까지 옛 값이 남는다.
  업체 목록은 고른 지역의 쪽(50줄)마다 그 줄 업체만 센다. 응답 시간은 구현 issue에서 잰다(1초 안).

## 4. 구현 issue 순서

새 기능 멈춤이 풀리고 ADR 0094·PDR-0015가 Accepted가 된 뒤의 순서다.

| 순서 | 일 | 선행 | 크기 | 파일이 겹치는 곳 |
|---|---|---|---|---|
| 1 | `새 고객에서 빼기`(admin-area §5) + 새 고객 판정 하나로 + 사업장 빼기·넣을 지역 변경 이력(각 소유 표에 추가 전용) + `같은 번호`→`같은 사업자번호`(화면·텔레그램 글) + ui-words 새 고객 정의 | 없음 | 중 | 고객 목록·고객 화면·`apps/dataplane/src/eatbid/monitoring/operator_alerts.py` |
| 2 | 연락 기록·다시 연락할 날 표·API(고객·업체 경로 둘), 고객 화면 연락 기록 판, 고객 검색에 기록 글. `domain-and-data.md`에 새 표 반영 | 없음 | 중 | 고객 화면(1과 순서대로) |
| 3 | 할 일 `/admin` + `listOperatorTasks`(§3 표 다섯 종류), 목록 위 지역 띠 옮기기, `/admin` 넘김 지우기·메뉴 정확 일치, `listUnset` port 고침 | 1, 2 | 중 | 고객 목록·운영 틀 |
| 4 | 함께 넣은 고객 계산 + 할 일 새 고객 줄·고객 화면 사업장 줄·`listOperatorSharedAttempts` | 3 | 중 | 할 일·고객 화면 |
| 5 | 영업 안 함·전화번호 표·API + 업체 한 곳 `/admin/firms/[id]` + 업체 목록 첫 꼴(지역 고르기) + 위 머리 검색(고객·업체). `domain-and-data.md`에 새 표 반영 | 2, 4, README §8 질문 2 답 | 중 | 새 화면·운영 틀 |
| 6 | 전국 업체 목록으로 바꾸기(#553 구현 순서 12) | 5, #553 순서 10 | 소~중 | 업체 화면 |
| 7 | 중복 투찰 `/admin/overlap`(admin-area §8, 별도 issue가 있으면 그쪽) | 없음 | 중 | 새 화면 |

- 1·2와 7은 파일이 겹치지 않아 따로 갈 수 있다. 3은 1·2 뒤다.
- **5는 영업 시작 전에 끝낸다.** 첫 달 영업이 어드민 안에서 시작되려면 업체를 고를 목록·적을 자리·들어갈 길이 함께 있어야 한다. #553·#554를 기다리지 않는다.
- **7(중복 투찰)은 4와 같은 때 끝낸다.** 함께 넣어 온 업체를 고객으로 받는 순간부터 실제 겹침을 재야 하기 때문이다.
- README §8 질문 2가 "수첩"이면 5에서 영업 안 함·전화번호·업체 연락 기록을 빼고 업체 목록·업체 한 곳(보기만)·위 머리 검색만 남긴다.
- #559가 입금 장부를 정하면 할 일에 `입금 대기` 종류와 `입금` 메뉴를 더하는 issue를 그쪽 순서에 넣는다. #560이 어드민 안 문의를 정하면 `문의` 종류도 같다.
  그 전까지 입금 금액은 이용권 쓰기의 메모에 적는다(운영 규칙).
- 시장 자리 API·`/seats` 정리는 ADR 0089 Consequences 쪽 정리 issue가 맡는다(이 순서에 넣지 않는다).
- **구현과 리뷰는 다른 세션이 맡는다.** 순서마다 구현 세션 하나가 쓰고, 그 코드를 쓰지 않은 리뷰어 둘이 본다. 하나는 반증 리뷰, 하나는 사장님 실사용 관점 리뷰다.
  리뷰어에게는 이 명세·issue acceptance·변경분만 주고 "왜 틀렸는지 찾아라"로 맡긴다. 결론이나 통과 요청은 주지 않는다. 고친 결과는 처음 본 리뷰어가 아니라 새 리뷰어가 다시 본다.
  화면 순서(3·4·5·6·7)의 시안·화면 대조는 디자이너 에이전트가 따로 맡는다.

## 5. 검증 기준(구현 issue에 옮길 것)

- 할 일: 이용권을 발급한 고객은 다음 읽기에서 새 고객 묶음에 없다. 넣을 지역을 정한 사업장은 지역 정할 사업장 묶음에 없다. 새 고객 묶음 수는 `new` 칩 수와 같다.
  업체를 못 찾았거나 업체가 둘이어도 지역이 있고 이용권이 있으면 할 일에 없다(값을 받는다). 만료된 지 14일 안에 이어지는 기간이 없으면 `만료됨`에 있다.
- 다시 연락할 날: 미래 날이 잡힌 채로 기록을 남기면 그대로다. 오늘이거나 지난 날이면 칸이 비어 열리고, 그대로 남기면 다시 연락이 풀린다. 기록을 가려도 날은 바뀌지 않는다.
  업체 쪽에서 잡아 둔 날은 그 업체가 고객 쪽이 되면 고객 줄로 할 일에 뜬다. 만료 14일이 지나 업체 쪽으로 돌아오면 마지막 등록 전에 적은 날은 할 일에 없다.
- 함께 넣은 고객: 시도 전체 공고에서 함께 넣은 업체도 센다. 같은 업체가 두 계정이면 세지 않는다. 개정본이 여럿이어도 공고 하나는 한 건이고, 최신 개정본이 취소면 세지 않는다.
  상대 쪽이 투찰 기록이 없어도 넣을 지역이 있으면 `넣을 지역 기준`으로 센다. 양쪽 중 하나라도 공고 집합이 없으면 0이 아니라 셀 수 없음이다. 만료 14일 안 고객도 센다.
- 연락 기록: 같은 requestId 두 번이면 한 줄. 가린 줄은 기본 목록에 없고 `가린 기록`에 처리자·시각과 함께 있다. 운영자가 아니면 403.
- 영업 안 함: 켜는데 사유가 없으면 400. 켜진 업체는 다시 연락에 없다. 전화번호를 비우면 행이 없다.
- 화면 글: 새 말(`할 일` · `연락 기록` · `연락 방법` · `가리기` · `가린 기록` · `영업 안 함` · `다시 연락할 날` · `마지막 연락` · `함께 넣은 고객` · `넣을 지역 기준` ·
  `만료됨` · `연락한 업체만` · `업체 연락 기록` · `영업 때 적은 번호`)은 그 화면을 만드는 PR이 ui-words에 등록한다(ui-words 머리 규칙).
  `승인 대기`·`신규`·`거두기`·`자리 배정`을 쓰지 않는다.
