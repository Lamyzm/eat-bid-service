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
- 명령 검색(Ctrl K): 메뉴 묶음 + `고객·업체 찾기` 묶음. 두 글자 이상이면 서버에 묻는다(§2). 결과 줄은 `고객 12 · 청솔푸드 · 194-**` / `업체 · [상호] · 김해시`.
- 메뉴 옆 수 배지는 두지 않는다. 할 일 수는 할 일 화면 묶음 머리에만 있다.

### 1.2 할 일 `/admin`

- 머리: `할 일`과 계산 시각(`12-10 08:02 기준`). 새로 고침 단추는 두지 않는다(화면을 다시 열면 다시 읽는다).
- 본문: 종류 묶음(README §5.1 표 순서). 묶음 머리 `새 고객 3`. 줄은 shadcn Table 44px, 휴대폰 390px에서는 카드.
- 줄 칸: 종류 칩 · 대상(고객 번호·이름 또는 업체 상호) · 사실(같은 번호·같은 지역·만료일·사업장 상태) · 경과(`3시간 전`·`2일 지남`) · 가는 곳 링크(줄 전체가 링크).
- 빈 화면: `할 일 없음`. 읽기 실패: `ReadFailure`(shared/ui/empty-state).
- 고객 목록 위의 `지역 정할 사업장 N곳` 띠는 `할 일`이 생기면 그 묶음으로 옮기고 목록에서 지운다(같은 목록을 두 곳에 두지 않는다).

### 1.3 고객 화면 연락 기록 판

- 위치: 고객 화면 왼쪽 칸, 변경 이력 위. 휴대폰은 admin-area §6 순서에서 변경 이력 앞.
- 입력: 종류 Select(`통화` · `문의` · `메모`, 기본 없음, 필수) · Textarea(1,000자) · `남기기`(LoadingButton). 실패하면 판 안에 `남기지 못했어요`.
- 줄: `12-10 14:20 · 통화 · 값이 안 뜬다고 하심. 확장 로그인 계정이 다름 · 운영자`. 줄 끝 `가리기`(접근 이름에 그 줄의 시각·종류를 붙인다). 가린 줄은 숨기고 `가린 기록 N`(`aria-expanded`)으로 펼친다.
- 사업장 줄에 그 사업장 업체의 업체 메모가 있으면 `업체 메모 2` 링크(업체 화면으로).

### 1.4 업체 `/admin/firms`

#553 map-design D7의 목록·지도 화면에 아래를 더한다.

- 칸: `우리 고객`(README §5.4, #553 `고객 여부`를 넓힘) · `영업`(`연락함` · `영업 안 함` · `–`) · `다시 연락`(날짜, 지났으면 주의 색 글자 `12-08 지남`).
- 거르기(Select, 주소에 남김): 영업 `전체 · 비어 있음 · 연락함 · 영업 안 함 · 다시 연락할 날 지남`, 우리 고객 `전체 · 우리 고객 없는 지역만`.
- 정렬은 #553 기본(활동 많은 순)을 따른다.

### 1.5 업체 한 곳 `/admin/firms/[supplierPartyId]`

- 왼쪽(넓은 칸): #554 업체 상세 본문. #554가 아직이면 성적 보기·값 보기 링크와 최근 투찰 공고 표(업체 장부 `getOperatorFirmLedger`)로 시작한다.
- 오른쪽 운영 판:
  - `우리 고객`: 고객이면 `고객 3 · 이용 중 · 만료일 2027-03-08` 링크. 같은 지역 고객이면 `같은 지역 고객 1`.
  - `영업`: 라디오 `연락함 · 영업 안 함 · 비어 있음` + 다시 연락할 날(Calendar, 비울 수 있음) + `영업 안 함`이면 사유 한 줄(필수). 저장 단추 하나. 바꾼 기록은 판 아래 `영업 기록 N`.
  - `메모`: 고객 연락 기록과 같은 모양, 종류는 `통화` · `메모`.
  - `연락처`: PDR-0013 결정 4의 주소·대표자·전화(모은 뒤). 글자로만.
  - 링크: `성적 보기` · `이 업체 값 보기` · `업체 점검`.

## 2. API 초안(운영 계약 family `operator`)

모두 `OperatorGuard` 아래, 기존 `operatorProblems`를 쓴다. 쓰기는 Origin 검사와 세션의 principal을 처리자로 남긴다.

| operationId(초안) | method·semantic path | 입력 | 출력 요지 |
|---|---|---|---|
| `listOperatorTasks` | GET `operator/tasks` | 없음 | `groups[]`(kind, count, items[] 최대 50) · `asOf`. 종류별 상한을 넘으면 `count`만 정확하고 `items`는 오래된 50 |
| `listOperatorNotes` | GET `operator/notes?subject=workspace:{id}` 또는 `supplier-party:{id}` | 대상, `includeRetracted` | 줄(noteId, kind, body, writtenAt, writtenBy, retractedAt?) |
| `addOperatorNote` | POST `operator/notes` | 대상, kind, body(1~1,000자), requestId | 만든 줄 |
| `retractOperatorNote` | POST `operator/notes/{noteId}/retraction` | 없음 | 가린 줄 |
| `getOperatorProspect` | GET `operator/firms/{supplierPartyId}/prospect` | 없음 | 지금 영업 칸(stage?, nextContactOn?, reason?) + 기록 |
| `setOperatorProspect` | PUT `operator/firms/{supplierPartyId}/prospect` | stage(`contacted`·`declined`·없음), nextContactOn(PlainDate·없음), reason(declined면 필수) | 새 지금 값 |
| `searchOperatorCustomers` | GET `operator/customer-search?q=` | q(2~40자) | 고객 후보 최대 10. 업체 후보는 이미 있는 `searchOperatorFirms`를 함께 부른다 |
| (#553) `listOperatorFirmDirectory` | GET `operator/firm-directory` | 지역·거르기·쪽 | #553 열 + `ourCustomer` · `prospect` 칸 |

- 대상 `subject`는 숫자 ID 둘 중 하나다(AGENTS 2). 이름·사업자번호로 가리키지 않는다.
- 날짜는 `PlainDate` 텍스트, 시각은 `instantTextSchema`다(AGENTS 15).
- 응답 key를 기존 응답에 더할 때는 opt-in query로 한다(배포 중 옛 web이 strictObject로 깨지는 함정).
- 할 일 응답은 종류마다 그 종류를 소유한 읽기 port를 부른다. `account`(새 고객·값 못 받는 사업장 — 지금 고객 목록의 `isNew`·`blocked_count` 판정),
  `entitlement`(만료 7일 전), `procurement`(지역 미정 — `listOperatorUnsetBusinesses`, 다시 연락). 할 일 use case는 이 port들을 묶을 뿐 판정 규칙을 다시 짜지 않는다.
  고객 목록 칩 수와 할 일 묶음 수는 같은 판정 함수에서 나온다.

## 3. 데이터 초안(`app` 스키마)

ADR 0094 결정 2·3. 둘 다 추가 전용이고 행을 지우지 않는다.

```text
app.operator_note
  operator_note_id   bigint identity pk
  workspace_id       bigint null   -- 고객 대상
  supplier_party_id  bigint null   -- 업체 대상(core.supplier_party, FK 없이 번호 참조 — 기존 app 표와 같은 방식)
  kind               text  check in ('call','inquiry','memo')
  body               text  check 1..1000자
  written_by         bigint not null -- principal
  written_at         timestamptz not null
  request_id         uuid unique     -- 다시 보내도 한 줄
  retracted_at       timestamptz null
  retracted_by       bigint null
  check (workspace_id is null) <> (supplier_party_id is null)   -- 대상은 정확히 하나
  index (workspace_id, written_at desc), (supplier_party_id, written_at desc)

app.sales_prospect_change
  sales_prospect_change_id bigint identity pk
  supplier_party_id  bigint not null
  stage              text null check in ('contacted','declined')  -- null = 영업 칸 비움
  next_contact_on    date null       -- KST 날짜
  reason             text null       -- declined면 필수
  changed_by         bigint not null
  changed_at         timestamptz not null
  index (supplier_party_id, sales_prospect_change_id desc)
  -- 지금 값 = 업체마다 가장 큰 change_id 줄(ADR 0065처럼 순서는 id)
```

- 메모 글은 운영자가 쓴 글이라 텔레그램·로그·외부 알림에 싣지 않는다(admin-area §9.2와 같은 규칙).
- 메모 글 검색은 고객 목록 검색(`listOperatorCustomers` q)에 `operator_note.body`를 더한다. 수백 곳 규모에서 `ilike`로 시작하고 느려지면 그때 잰다.
- 할 일 계산은 읽을 때 한다. 다시 연락 종류는 `sales_prospect_change` 지금 값에서 `next_contact_on <= 오늘(KST)`이다.
- **새 고객 판정의 원천은 하나다.** `account`의 고객 판정 함수가 "사업장을 등록한 적이 있음(뺀 사업장 포함, `operator-event-queries.ts`의 새 고객 알림과 같은 기준) ∧ 이용권 이력 없음 ∧ `새 고객에서 빼기` 안 함"으로 정한다. 지금 `isNew`는 이용권 이력만 보므로
  순서 1이 사업장 조건과 빼기 조건을 더하고 목록 칩도 같이 바꾼다. 빼기는 `account` 소유 저장 열(admin-area §5의 "저장 열")에 처리자·시각과 함께 둔다.
  `operator_event`의 `customer_dismissed`는 텔레그램 감시용 사건이라 같은 거래에서 쓰기만 하고 판정 원천으로 읽지 않는다.
- **같은 지역 겹침**: 두 고객의 넣을 지역 코드 집합에서 시도 전체 코드를 뺀 교집합이 비어 있지 않으면 겹친다. 시도 전체 코드는 이미 있는
  판별(`apps/server/src/modules/procurement/infrastructure/drizzle/eligibility-area-sql.ts`, eaT 참가제한지역 체계 하나의 소스 형식 사실)을 재사용한다. 이름 문자열로 가리지 않는다(AGENTS 2). 업체 쪽(`우리 고객` 칸)은 그 업체의 지난 12달 투찰 참가제한지역 코드 집합에 같은 규칙을 쓴다.
  업체마다 이 집합을 화면 요청 때 다시 세면 무거우므로 #553 순서 10의 mart(업체별 행)에 코드 집합을 함께 싣는다.
- 할 일 종류별 줄 상한(50)은 수백 곳 규모를 위한 것이다. 지금 규모에서는 닿지 않는다.

## 4. 구현 issue 순서

새 기능 멈춤이 풀리고 ADR 0094·PDR-0015가 Accepted가 된 뒤의 순서다.

| 순서 | 일 | 선행 | 크기 | 파일이 겹치는 곳 |
|---|---|---|---|---|
| 1 | `새 고객에서 빼기`(admin-area §5) + 새 고객 판정 하나로(§3) + 사업장 빼기·넣을 지역 변경에 처리자·시각 이력(각 소유 표에 추가 전용) | 없음 | 소~중 | 고객 화면·고객 목록 |
| 2 | 운영 메모 표·API·고객 화면 연락 기록 판·고객 검색에 메모 | 없음 | 중 | 고객 화면(1과 순서대로) |
| 3 | 할 일 `/admin` + `listOperatorTasks`(새 고객·만료 7일 전·값 못 받는 사업장·지역 미정), 목록 위 지역 띠 옮기기, `/admin` 넘김 지우기 | 1 | 중 | 고객 목록 |
| 4 | 같은 지역 고객 칸(할 일 새 고객 줄·고객 화면 사업장 줄) | 3 | 소 | 할 일·고객 화면 |
| 5 | 영업 칸 표·API(`sales_prospect_change`) + 할 일 다시 연락 종류 | 3, README §8 질문 2 답 | 소~중 | 할 일 |
| 6 | 업체 목록 `/admin/firms`(#553 구현 순서 12) + 우리 고객·영업 칸·거르기 | 5, #553 순서 10 | 중 | 새 화면 |
| 7 | 업체 한 곳 `/admin/firms/[id]` 운영 판(메모 대상 업체 포함) | 2, 6, #554 업체 상세 | 중 | 새 화면 |
| 8 | 명령 검색 고객 찾기 `searchOperatorCustomers` + 업체 찾기(`searchOperatorFirms` 재사용) | 6 | 소 | 운영 틀 |
| 9 | 중복 투찰 `/admin/overlap`(admin-area §8, 별도 issue가 있으면 그쪽) | 없음 | 중 | 새 화면 |

- 1·2와 9는 파일이 겹치지 않아 따로 갈 수 있다. 3은 1 뒤다(새 고객 판정을 하나로 만든 뒤 할 일이 그것을 쓴다).
- **9(중복 투찰)는 4와 같은 때 끝낸다.** 같은 지역 두 번째 고객을 받는 순간부터 원칙이 지켜지는지 재야 하기 때문이다.
- README §8 질문 2가 "수첩"이면 5·6의 영업 칸·7·8을 통째로 뒤로 미룬다. 6의 업체 목록(보기만)은 #553 순서대로 간다.
- #559가 입금 장부를 정하면 할 일에 `입금 대기` 종류와 `입금` 메뉴를 더하는 issue를 그쪽 순서에 넣는다. #560이 어드민 안 문의를 정하면 `문의` 종류도 같다.
- 시장 자리 API·`/seats` 정리는 ADR 0089 Consequences 쪽 정리 issue가 맡는다(이 순서에 넣지 않는다).

## 5. 검증 기준(구현 issue에 옮길 것)

- 할 일: 이용권을 발급한 고객은 다음 읽기에서 새 고객 묶음에 없다. 넣을 지역을 정한 사업장은 지역 미정 묶음에 없다. 종류별 판정이 고객 목록 칩 수와 같다.
- 메모: 같은 requestId 두 번이면 한 줄. 가린 줄은 기본 목록에 없고 `가린 기록`에 처리자·시각과 함께 있다. 운영자가 아니면 403.
- 영업 칸: `안 함`인데 사유가 없으면 400. 다시 연락할 날이 오늘이면 할 일에 나온다. 기록은 바뀔 때마다 한 줄씩 는다.
- 화면 글: 새 말(`할 일` · `연락 기록` · `가리기` · `가린 기록` · `영업` · `연락함` · `영업 안 함` · `다시 연락할 날` · `같은 지역`)은 그 화면을 만드는 PR이 ui-words에 등록한다(ui-words 머리 규칙).
  `승인 대기`·`신규`·`거두기`·`자리 배정`을 쓰지 않는다.
