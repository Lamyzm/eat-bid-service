---
id: DOMAIN-AND-DATA
status: active
canonical_for: domain-model-ssot-and-code-schemes
last_reviewed: 2026-12-31
review_trigger: authority-schema-identity-or-code-scheme-change
---

# 도메인·데이터·코드 체계

## 1. 데이터 권위와 스키마 소유권

| 계층 | 저장소 | 권위가 있는 질문 | 변경 방식 |
|---|---|---|---|
| source evidence | R2 `raw/` | 소스가 언제 어떤 바이트를 보냈는가? | append-only, content-addressed |
| ingestion control | PostgreSQL `ingest` | 어떤 실행·관측·격리가 있었는가? | dataplane 기록 |
| canonical facts | PostgreSQL `core` | 원본을 현재 규칙으로 해석한 업무 사실은 무엇인가? | 검증된 projector만 발행 |
| user state | PostgreSQL `app` | 사용자가 무엇을 선택·기록·확인했는가? | API만 쓰기 |
| analytics | PostgreSQL `mart` | 특정 기준시점/버전의 파생 분석은 무엇인가? | projector가 교체 가능하게 생성 |
| operations shape | PostgreSQL `monitoring` | 감시 회차마다 시스템이 어떤 모양이었는가? | check-expectations가 회차당 한 행 append |

각 사실의 권위 저장소는 하나다. `monitoring`은 권위 계층이 아니라 관측의 기록이다 — 위 넷을 읽어
회차마다 센 값이며 판정(알림)의 근거로 쓰지 않는다(ADR 0046 결정 4). R2 raw는 canonical 검색 모델이 아니고, `core`는 사용자 메모를
소유하지 않으며, `mart`는 원본 사실을 대신하지 않는다.

권장 DB 역할은 `migrator`, `ingestor`, `projector`, `api`다. API는 `core`/`mart`를 읽고
`app`만 쓴다. ingestor는 `ingest`만, projector는 검증된 `ingest`를 읽어 `core`/`mart`를 쓴다.

dataplane이 `app`을 읽는 곳은 다섯이다. `app`에는 쓰지 않는다.

- 학습 맞춤 값을 계산할 업체를 고르려고 계산 대상 view `app.learned_pick_value_target`을 SELECT한다([ADR 0089](../adr/0089-account-pass-gates-values.md) 결정 6).
  view는 이용권 × 등록 × 사업자번호 대조 × 학습 지정을 묶어 "이용권 계정의 학습 업체"를 내고, 소유자 권한으로 바닥 표를 읽으므로
  dataplane은 이용권·사업장·지정 표 자체에 닿지 않는다. 규칙의 권위는 서버이고(대조 `registered-business-queries.ts`, 학습 업체
  `account-learned-firm.ts`) 서버 통합 시험이 view와 같은 답인지 묶는다. 값 지연 감시(`learned-pick-value-lag`)도 이 view를 읽는다.
  view는 질의 시각으로 만들어 이력이 없으므로 `target_since` 열(그 줄을 바꿀 수 있는 사건 중 가장 늦은 시각)로 "회차 전부터 대상이었나"를
  가늠한다(#628). 옛 스위치 표 `app.learned_pick_enablement`는 이제 아무도 읽지 않고, 그 SELECT 권한은 감시 배포 다음 배포에서 거둔다.
- 업체 재생 성적이 대기 줄을 고르려고 확인 대상 표 `app.value_check_target`과 값 받는 업체 view `app.learned_pick_value_target`을 SELECT한다([ADR 0123](../adr/0123-value-model-firm-month-score-in-dataplane-replay.md) 결정 2).
  넣고 뺀 것은 운영자 API만 쓰고, 계산 상태는 dataplane이 app에 적지 않고 성적 build 원장에서 파생한다.
- 15분 감시가 운영 알림을 보내려고 운영 사건 표 `app.operator_event`를 SELECT한다([ADR 0089](../adr/0089-account-pass-gates-values.md) 결정 10).
  보낼 사실은 서버가 쓰는 순간 그 줄에 굳혀 두므로 사업장·이용권·계정 표는 열지 않는다.
- 값을 계산할 공고를 고르려고 계정의 자리 `app.account_seat`의 계정, 지역, 넣은 시각, 뺀 시각 네 열을 SELECT한다([ADR 0156](../adr/0156-values-only-in-account-seat-region-and-one-ticket-set-per-notice.md) 결정 14).
  품목과 넣은 운영자는 열지 않는다. 값이 빠졌는지 보는 감시도 같은 열을 읽는다.
- 밤 업체 build가 너무 높게 넣은 투찰을 따로 세려고 업체 목록 기준 `app.operator_firm_list_rule_change`의 줄 번호와 배수 두 열을 SELECT한다([ADR 0157](../adr/0157-firm-period-summary-and-operator-firm-list.md) 결정 3).
- 값 도달 감시(`value-coverage`, `value-target-drift`)가 view를 거치지 않고 견주려고 등록 사업장과 이용권 표에서 판정에 드는 열만 SELECT한다([ADR 0119](../adr/0119-pipeline-reliability-invariants.md) 결정 2).

수집이 "정상이면 어떠해야 하나"는 `ingest.collection_source`가 소유한다([ADR 0092](../adr/0092-collection-expectations-in-one-ingest-table.md)).
(source, mode)마다 예약 주기, 최소 건수(0건 성공 판정), 공고가 실제로 나온 마지막 회차 기준의 신선도와 판정 창을 분 단위 정수로 적고,
값마다 판정 규칙 버전과 근거 실측을 함께 든다. 행은 마이그레이션 시드로만 바뀐다. 관측(`ingest.run`)과 기준(이 표)을 나눠, 기준이
바뀌어도 관측은 그대로다. 판정 창은 0건이 이어지는 것을 사고로 볼 시간대이지 수집이 도는 시간대가 아니다 — 정시 수집은 매일 24시간 돈다(ADR 0133).
감시 평가기가 이 행으로 판정하고, 운영자 관제 화면은 같은 행을 읽어 보여 줄 뿐 다시 판정하지 않는다.
`last_success_at`·연속 실패 수처럼 `ingest.run`에서 셀 수 있는 값은 저장하지 않는다.

감시 줄(ADR 0115 결정 3)의 운영 상태는 표 셋이 소유한다(#806). `ingest.watch_tick`은 감시 회차마다 결과(`no-new`·`published`·
`held`·`paused`·`failed`) 한 줄이다 — run 상태를 늘리지 않으므로 eaT를 부르지 않은 보류·멈춤 회차는 run 없이 이 줄만 남는다.
`ingest.watch_control`은 줄마다 한 줄인 운영 스위치(2시간 상한 멈춤, 보류 뒤 물러서기, 사람 확인)이며 기대가 읽는 수집 줄 기준
`collection_source`(마이그레이션으로만 바뀜)와 수명주기가 달라 따로 둔다. `ingest.attempt_watch_call`은 원천 키마다 감시 회차가
공고 단위(404, 레코드 범위 격리)로 실패한 수로, 세 번이면 감시 줄이 그 공고를 놓고 정시 수집에 맡긴다. 감시 줄의 `new`는 저장하지
않고 활성 발행·제외 원장·이 수에서 매 회차 판정한다.

공고마다 "우리 목록에서 처음 본 회차·시각"은 `ingest.attempt_first_seen`이 소유한다([ADR 0115](../adr/0115-auction-event-drives-collection-and-values.md) 결정 2, #634).
목록 원문은 R2에만 있어 DB에서 다시 만들 수 없으므로, 실시간 모드(`poll-open`·`poll-results`·`daily-reconcile`)의 discover가 목록을 다
읽고 닫힌 순간 원천 키(`source_system`, `external_bid_id`)마다 한 번만 적는다. 백필은 적지 않는다. 직전 회차와 그 회차의 창 안에
있었는지(입찰 시작일 ≤ 창 끝 날짜)를 함께 적어 대용 시작점이 지연을 작게 잡지 않게 한다. 게시(`core.auction_revision.posted_at`,
eat-v7부터 `FRST_REG_DT`)·감지·raw·발행·보임·값 시각을 묶는 것은 저장하지 않는 view `monitoring.auction_latency` 하나이며, 첫 감지
7일 창만 읽는다. 이 view는 소유자 권한으로 ingest·core·mart를 읽으므로 Grafana 자격에서는 거둔다.

어느 수집 단계가 어느 표에 어떤 transaction 경계로 쓰는지는 [수집 쓰기 지도](ingestion-write-map.md)가
모듈 단위로 답하고, 각 스키마의 현재 표·컬럼·외래키 모양은 [생성된 ERD](generated/)가 보여 준다.

## 2. 식별자 원칙

문자열을 모두 제거하는 것이 목표가 아니다. **문자열이 정체성과 관계를 암묵적으로 결정하는
상태를 제거하는 것**이 목표다.

문자열이 남는 곳:

- 정부/외부 코드의 원문 값: 선행 0을 보존하는 `text`
- 이름, 주소, 원본 라벨, 설명, 사용자 메모
- content hash, object key처럼 계약으로 정의된 기술 식별자

문자열을 쓰지 않는 곳:

- 내부 PK/FK와 엔터티 간 조인
- 이름·주소를 합친 복합 키
- URL의 기관/지역/공고 식별자
- 지역·기관·사업자 동등성 비교

외부 경계의 식별자는 다음 3항으로 유일하다.

```text
(source_system, code_scheme, code)
```

예: `('eat', 'eat:organization', '00001234')`. 수신 후 `code_value_id bigint` 또는 해당
도메인 엔터티의 내부 bigint ID로 해소한다. 화면 URL은 `/organizations/4821`,
`/auction-attempts/918244`처럼 내부 ID를 쓴다.

## 3. 핵심 도메인 모델

```mermaid
erDiagram
    PRINCIPAL ||--o{ IDENTITY_SUBJECT : authenticated_as
    PRINCIPAL ||--o{ WORKSPACE_MEMBERSHIP : joins
    WORKSPACE ||--o{ WORKSPACE_MEMBERSHIP : contains
    WORKSPACE ||--o{ WORKSPACE_SUPPLIER : operates
    SUPPLIER_PARTY ||--o{ WORKSPACE_SUPPLIER : assigned
    WORKSPACE ||--o{ BID_WORK_ITEM : owns
    SUPPLIER_PARTY ||--o{ BID_WORK_ITEM : evaluates_as
    AUCTION_ATTEMPT ||--o{ BID_WORK_ITEM : concerns

    AUCTION_ATTEMPT ||--o{ AUCTION_REVISION : revised_as
    AUCTION_ATTEMPT ||--o{ AUCTION_RELATION : related_from
    AUCTION_REVISION ||--o{ AUCTION_ORGANIZATION : involves
    AUCTION_REVISION ||--o{ AUCTION_REVISION_CODE_VALUE : coded_as
    ORGANIZATION ||--o{ AUCTION_ORGANIZATION : participates_as
    AUCTION_ATTEMPT ||--o{ BID_SUBMISSION : receives
    SUPPLIER_PARTY ||--o{ BID_SUBMISSION : submits
    AUCTION_ATTEMPT ||--o{ AWARD_DECISION : results_in

    CODE_SCHEME ||--o{ CODE_VALUE : defines
    CODE_VALUE ||--o{ CODE_LABEL_OBSERVATION : labelled_as
    CODE_VALUE ||--o{ CODE_MAPPING : maps_from
    CODE_VALUE ||--o{ EXTERNAL_IDENTIFIER : resolves
```

### 3.1 AuctionAttempt

입찰 업무 사실의 중심이다.

- 내부 PK: `auction_attempt_id bigint`
- 외부 유일성: `(source_system, ELCTRN_BID_ID)`
- 화면용 공고번호 `ELCTRN_BID_NO`는 별도 속성이고 PK가 아니다.
- 화면용 공고번호는 nullable revision 속성이고 attempt identity 행에는 저장하지 않는다.
- `AuctionRevision`은 `normalized_record_id`를 직접 참조하고 그 interpretation으로 유일하다.
- 같은 normalized record replay는 revision을 재사용하고 새 parser interpretation은 별도 revision이다.
- 공고 상태, 공고 변경, 취소, 마감, 금액, 방식의 시간 변화를 보존한다.
- 재입찰/상위 공고 관계는 `core.auction_attempt_link`가 갖는다. 관측 원본은 `ds_bidHistory` 행과
  `ds_info.UP_ELCTRN_BID_ID`이며 관계 종류는 `chain_member`와 `parent` 둘이다
  ([ADR 0033](../adr/0033-bid-submission-partitioning-and-supplier-core.md) §1).
- 공고번호 접미사나 제목을 파싱해 차수를 만들지 않는다.
- **재입찰 여부는 원천이 준 코드로 읽는다.** `ds_info.PBANC_CHG_GB_CD`(000 일반공고 / 001 변경공고 /
  003 재입찰)가 `core.auction_revision_code_value`의 role `announcement_change_kind`로
  `eat:announcement-change-kind` code value를 가리키며 eat-v5부터 관측된다(EAT-262). 이름이 "재입찰 여부"인
  `RBID_YN`은 일반공고에서도 91.7%가 `Y`라 그것으로 거르면 거의 전부가 통과한다
  (`docs/audit-source/SOURCE-FIELDS.md` T13). 사슬을 잇는 것은 여전히 `auction_attempt_link`이고 이 코드는
  그 사슬 위에서 이 게시가 무엇인지를 말한다.
- **사슬 상대는 내부 attempt id로만 잇는다.** 아직 수집하지 않은 상대에게도 `AuctionAttempt` identity
  행(`source_system`·`external_bid_id`만)을 먼저 발급하고 그 id로 관계를 만든다. 외부 문자열을 관계
  키로 들고 있다가 나중에 잇지 않는다(규칙 2).
- **그래서 revision이 0개인 `AuctionAttempt`는 유효한 상태다.** "관계로만 알려진 공고"라는 뜻이며
  오류가 아니다(규칙 3).
- **공고 수를 세는 질의와 공개 API는 revision의 존재를 조건으로 삼는다.** `auction_attempt`를 그냥
  세면 아직 관측하지 못한 사슬 상대까지 공고로 발표하게 된다.

### 3.2 Organization

`School`이 아니라 보편 `Organization`을 기준정보로 둔다.

- 기관 유형: 학교, 유치원, 어린이집, 교육청, 공공기관 등
- `OrganizationIdentifier`: eaT `PURR_CD`, 필요한 경우 `PURR_ID`, 향후 NEIS 코드 등
- `AuctionOrganization`: revision별 구매기관, 대표기관, 수요기관, 배송지 등 role을 가진 관계
- 공동구매는 공고 하나에 N개 대상 기관을 연결한다.

기관명·주소는 속성/관측값이다. 이름이 같거나 바뀌어도 기관 정체성이 바뀌지 않는다. eaT projector는
`PURR_CD`만 기관 식별자로 사용하고 새 기관을 `type='unknown'`, `canonical_name=NULL`로 만든다.
`PURR_NM`은 `language='und'`인 observation-scoped code label 증거이며 별도 reconciliation 정책 없이
canonical 이름이나 학교 유형으로 승격하지 않는다.

**그래서 `core`는 revision마다 그 원본 관측의 정확한 시각을 이미 갖고 있다.** 구매기관 이름이 수집
계약의 필수 필드라 projector는 revision을 앉히는 같은 transaction에서 raw `fetched_at`을
`code_label_observation.observed_at`으로 남긴다. `ingest`를 읽지 못하는 API 역할이 회차의 관측 시각을
알아야 할 때는 이 관계를 읽는다 — 선택한 revision의 `observation_id`와 `eat:organization` 소유 체계의
code value가 짝인 label 관측이다. `organization_identifier.observation_id`는 정체성을 처음 이은 관측이라
회차 시각이 아니고, 다른 소유기관의 code scheme 라벨은 같은 시각으로 섞지 않는다(규칙 6). 후보가
하나의 시각으로 모이지 않으면 하나를 골라 채우지 않고 무결성 결함으로 닫는다(규칙 3).

### 3.3 SupplierParty

법적 사업자와 소스 계정을 분리한다.

- `SupplierParty`: 사업자등록번호 등 법적 정체성
- `SourceSupplierAccount`: eaT `SHIPPER_CD` 같은 소스별 참여 계정
- 한 법적 사업자에 여러 소스 계정이 있을 수 있고 그 반대 관계는 명시적으로 검증한다.
- 워크스페이스는 `app.registered_business`로 자신이 운영한다고 적어 둔 사업자를 가리킨다.

**승격 규칙**([ADR 0033](../adr/0033-bid-submission-partitioning-and-supplier-core.md) §1). `eat:business-number`
(`BIZ_NO`) 관측이 있으면 그 code value가 `SupplierParty`의 유일 키이고, 같은 사업자번호를 가진 여러
계정은 한 party에 붙는다. 사업자번호가 없으면 그 계정이 자기 party를 갖는다. 나중에 사업자번호가
관측되어 둘이 같은 사업자로 밝혀져도 **자동 병합하지 않는다** — 병합은 `code_mapping`과 같은 급의
명시적 reconciliation이다(규칙 3). 레이크 전수 명단 11,080,463행에서 `BIZ_NO` 결측은 0건이지만
(계산 버전 `eat-v2-r4-eat43`) 소스가 그 필드를 보장하지 않으므로 결측 경로를 없애지 않는다.

업체명(`SHIPPER_NM`)은 그 이름이 관측된 투찰 행의 `core.bid_submission.supplier_label`이다
([ADR 0063](../adr/0063-supplier-label-lives-on-the-submission.md)). 계정이 어느 업체였는지를 그 시점의 투찰이
말하듯(ADR 0049) 이름도 같은 응답 같은 행의 관측이다. 여전히 관측이지 정체성이 아니므로
`supplier_party.canonical_name`으로 승격하지 않고 조인·식별에 쓰지 않는다. 이름이 바뀌어도 정체성은 바뀌지 않는다.
기관·지역·참가제한지역·투찰 상태 라벨은 계속 `code_label_observation`에 남는다. 업체명 관측 행은 투찰 행을
채운 뒤 그 표에서 지웠다(EAT-314).

#### 워크스페이스가 등록한 사업자

`app.registered_business`는 **사용자 작성 상태**이지 관측 사실이 아니다. 사용자가 "내 화면의 기준을 이
사업자로 놓아 달라"고 적어 둔 것이며 법적 소유권 증명이 아니다. 소유권 경계와 근거는
[ADR 0032](../adr/0032-authentication-and-authorization-boundary.md) §7이 정한다.

- 등록 입력은 사업자등록번호 문자열이지만 정체성은 `registered_business_id bigint`다. 대조는
  `eat:business-number` scheme의 정확한 번호 일치 하나다.
- **`core` 연결은 저장하지 않고 조회가 파생한다.** `app`에 `supplier_party_id`를 저장하면 나중에 원본이 그
  사업자를 처음 관측해도 저장된 `null`이 그대로 남아 영원히 미연결이 된다. 사용자 입력 등록은 `app`의
  권위이고 번호→`SupplierParty`는 `core`의 권위이므로, 조회가 그때의 `core` 사실로 연결을 만든다.
- **관측되지 않은 번호도 등록은 보존한다.** 사용자 입력으로 `core.supplier_party`나 `core.code_value`를
  만들지 않는다(규칙 1·3). "원본에서 아직 관측되지 않음"과 "참여하지 않음"은 서로 다른 사실이며 화면과
  응답에서 구분한다.
- **한 번호가 서로 다른 party 둘을 가리키면 연결을 고르지 않는다.** 승격 규칙이 자동 병합을 금지하므로
  그 상태는 증거 불일치이고 조회는 실패한다. 하나를 고르면 남의 성적표를 내 것으로 붙이는 일이다.
- **활성 등록의 유일성은 워크스페이스 안에서만 강제한다.** `revoked_at is null`인 행에 대해
  `(workspace_id, business_number)` 부분 unique를 건다. 같은 번호를 서로 다른 워크스페이스가 등록하는
  것은 충돌이 아니다. 사업자등록번호는 공개 정보라 전역 선착순 잠금은 방어가 아니라 서비스 거부다.
- 비공개 자료의 격리는 등록이 아니라 `workspace_membership`이 한다.
- **빼기는 한 번이고 그 줄이 이력이다.** 빼면 `revoked_at`과 뺀 사람 `revoked_by_principal_id`를 남긴다. 다시 넣으면 새 줄이라 한
  줄은 두 번 빠지지 않는다. 고객이 뺐는지 운영자가 뺐는지는 뺀 사람이 그 계정 구성원인지로 읽는다. 열이 생기기 전에 뺀 줄의 처리자는
  비어 있다(모름, ADR 0094 결정 4).

사업자별 위치도 같은 성격의 `app` 상태다. `app.registered_business_location`은 사용자가 적은 주소 문장
하나(`address_text`)만 보존하고, 위치 미설정은 **행이 없는 것**이다. 행정구역 코드 열도 좌표 열도 두지
않는다. 채울 출처가 없는 열은 결국 주소 문자열 파싱으로 채워지고 그 추측이 §4.2의 행정안전부 체계와
같은 자리에 앉는다(규칙 6). 주소 검색과 지도 위 점은 정확한 좌표 출처를 확인한 뒤 열을 함께 추가한다.

넣을 공고 목록의 지역은 사업장이 지난 투찰에서 받은 eaT 참가제한지역 코드에서 읽을 때 파생한다(#419, ADR 0089). 지난 투찰이 없는
사업장만 운영자가 정한 지역을 `app.registered_business_eligibility_area`(등록, 참가제한지역 code value, 정한 사람·시각)에 둔다.
관측이 있으면 이 줄은 읽지 않는다 — 운영자가 적은 값이 관측을 덮지 않는다(규칙 3). code value 열은 core를 가리키는 FK 없이 숫자로
두고, 읽는 쪽이 참가제한지역 체계를 함께 걸어 다른 체계 코드를 버린다(규칙 6). 이 표는 통째로 바꾸므로, 바꿀 때마다 더한 코드·뺀 코드·
바꾼 사람·시각을 `app.registered_business_area_change`에 한 줄씩 더한다(고치지 않음, 바뀐 것이 없으면 줄 없음 — ADR 0094 결정 4).

운영자가 `새 고객에서 빼기`를 누르면 `app.workspace`의 `new_customer_dismissed_at`·`new_customer_dismissed_by_principal_id`에 남는다
(둘은 함께 있거나 함께 없다). 새 고객 판정(사업장 등록 이력 ∧ 이용권 이력 없음 ∧ 빼기 안 함)의 원천은 이 열이고, 같은 거래에서 남기는
`app.operator_event` `customer_dismissed`는 텔레그램 감시만 읽는다(ADR 0094 결정 1).

### 3.4 BidSubmission과 AwardDecision

`won boolean`으로 개찰 사실을 축약하지 않는다.

- `BidSubmission`: 업체, 제출/취소 상태, 제출 시각, 금액, 투찰률, 순위, source status
- `AwardDecision`: 낙찰/유찰/재공고 등 결정, 결정 시각, 선택된 submission/업체, 원본 근거
- `ReservePriceDraw`: 복수예정가격 추첨 후보(번호·배율·금액)와 원천이 말한 뽑힘 표시
- withdrawal은 낙찰 실패와 다른 상태다.
- 동일 공고의 source revision에 따라 결과가 정정될 수 있으므로 관측 이력을 보존한다.

#### 확정된 열과 파티션

[ADR 0033](../adr/0033-bid-submission-partitioning-and-supplier-core.md) §1·§3이 다음을 확정했다.
`packages/db/src/schema/core/bidding.ts`가 DDL의 권위다.

- **grain은 revision이다.** `core.bid_submission`의 발행 grain은
  `(auction_revision_id, roster_ordinal, opened_at)`이고 `roster_ordinal`은 `ds_bidList`의 관측 순서
  (0-based)이지 소스가 준 번호가 아니다. 소스 정정으로 새 revision이 생기면 명단이 한 벌 더 쌓이며
  현재 뷰는 최신 revision을 고르는 질의가 만든다. 최신은 관측 번호 순이다(`observation_id desc, auction_revision_id desc`,
  [ADR 0065](../adr/0065-latest-revision-is-latest-observation.md)) — 개정본 번호는 투영 순서라 늦게 투영된 옛 관측이 더 큰 번호를 얻는다.
- **`core.bid_submission`은 `opened_at`으로 range 파티션한다.** 경계는 KST 연도이고 커버리지는 2015~2027
  열세 연도 + `DEFAULT`다. 처음에는 2023~2027이었는데, 백필 바닥이 2021-09로 내려간 뒤 2021·2022 투찰 약 890만
  행이 `DEFAULT`에 몰려 2015까지의 6년 백필 전에 연도를 열었다(2026-10-07, EAT-306). **백필 바닥을 연도 파티션보다
  아래로 내리기 전에 그 해 파티션을 먼저 연다** — `DEFAULT`에 그 해 행이 쌓인 뒤에는 떼고·옮기고·붙여야 한다(ADR 0033
  §3). 파티션 키는 nullable이며 그래서 이 테이블에는 primary key가 없고 `unique nulls not distinct` 둘이 대리키와
  발행 grain을 각각 지킨다.
- **`won boolean`도, 계산된 실효하한도, "무효" 열도 두지 않는다.** 판정 권위는 `BID_STT` 코드
  하나이고 그날 하한은 `mart`의 파생 계산이다(규칙 7·8). 이 금지는 열 목록 테스트가 집행한다.
- **공고 조건은 `core.auction_revision`에 열과 코드 관계로 있다.** 하한율은
  `auction_revision.floor_rate numeric(6,3)`(null 허용, `PLNPRCE_SUCBD_STD` 관측 그대로)이고, 낙찰 방식
  (`SUCBID_DCSN_MTH_CD`)과 예정가격 방식(`PLNPRC_TYPE_CD`)은 `core.auction_revision_code_value`의 role
  `award_method`·`planned_price_method`로 각각 `eat:award-method`·`eat:planned-price-type` code value를
  가리킨다. 단독입찰 처리 방법(`SGNS_BID_PRCS_MTHD_CD`)은 role `solo_bid_method`로 `eat:solo-bid-method`를 가리키며
  eat-v4부터 관측된다 — 참여 0곳이 기회인지 유찰 신호인지를 가르는 조건이다(EAT-249). 같은 표가 role
  `announcement_change_kind`도 갖지만 그것은 낙찰 조건이 아니라 계보 사실이라 정규화 계약에서는 `terms`가 아니라
  `lineage`가 싣는다(EAT-262, 위 `AuctionAttempt` 절). 코호트 키를 `source_payload` jsonb 경로에 묶어 두지 않기 위한 것이며
  [ADR 0033](../adr/0033-bid-submission-partitioning-and-supplier-core.md) §6이 정했다. v1 record에는
  `terms` 블록이 없어 v1 발행은 `floor_rate`가 null이고 두 role 관계를 만들지 않는다. 품목은 role `item`으로
  `eatbid:auction-item` 원자 code value를 가리키며, 라벨 한 문자열이 원자 여러 행으로 투영되므로 한 revision에
  같은 role 행이 여럿 선다(EAT-230, 마이그레이션 `20260916114829_auction_revision_code_value_item_role`).
  품목 원자가 없는 이유는 role `main_item_restriction`이 말한다. `ds_info.MN_TRMT_LMT_YN`(주요 취급 품목으로 참가를
  제한하는가, Y/N)을 `eat:main-item-restriction` code value로 가리키며, `N`이면 원천이 주요 품목을 비운다(183,777건 예외 0).
  시장 자리는 이 `N`을 "품목 제한 없음" 품목 칸으로 받는다([ADR 0072](../adr/0072-main-item-restriction-as-seat-item.md)).
  인증 종류(`CERT_KND_CD`)는 role `certification_kind`로 `eat:certification-kind`를 가리키되 뜻을 확정하지 못해 아무
  판정에도 쓰지 않는다. 둘 다 eat-v6부터 관측되고, 그 전 해석의 revision에 연결이 없는 것은 미관측이지 `N`이 아니다.
  `packages/db/src/schema/core/procurement.ts`가 DDL의 권위다.
- **revision은 정규화 기록의 jsonb 사본을 들지 않는다(EAT-308).** 예전 `source_payload` 열은 `normalized_record_id`가 이미 가리키는
  `ingest.normalized_record.normalized_payload`와 같은 사본이었다(운영 표본 200/200 일치, 표마다 약 7GB). 읽는 곳이
  쓰던 경로 넷은 열 `roster_submission_count`(정규화 명단 줄 수, v1은 null)·`source_roster_size`(원본이 말한 명단
  크기)·`source_category_label`(품목 분류 관측 라벨)·`lineage_observed`(사슬 블록을 가진 계약이었는가, 거짓은
  "모름")로 옮기고, `{schedule,announcedAt}`은 이미 있는 `announced_at`과 운영 126만 행 모두 같아 그 열을 읽는다.
  두 배포에 걸쳐 열을 채운 뒤 `source_payload`를 지웠다. 정규화 기록 전체가 필요하면 `normalized_record_id`로
  찾아간다. 관측 원문은 R2 raw와 정규화 기록에 남는다(규칙 3).
- **`posted_at`은 원천의 초 단위 등록 시각이다(#634, ADR 0115 결정 2).** `announced_at`은 날짜뿐인 `PBANC_YMD`라 하루 중 언제
  올라왔는지 말하지 못한다. eat-v7부터 `ds_info.FRST_REG_DT`를 `schedule.postedAt`(가산 optional)으로 읽어 이 열에 둔다. null은
  "그 해석이 읽지 않았거나 원천이 비웠다"이고 재파싱으로 채운다. 이 값이 "게시 순간"인지는 측정이 가른다.
- **`opened_at`은 개찰 예정 시각이고 실제로 연 시각은 `actual_opened_at`이다(#1311).** 앞의 것은 `ds_info.OPNG_DT`, 뒤의 것은
  `ds_info.RL_OPNG_HR`이며 대개 뒤의 것이 늦다. eat-v8부터 `schedule.actualOpenedAt`(가산 optional)으로 읽어 새 열에 둔다. 정렬·파티션·
  기간 조건은 계속 `opened_at`을 쓴다. null은 "그 해석이 읽지 않았거나, 아직 열지 않았거나, 원천의 꼴이 달라 읽지 못했다"이다. 꼴이 다른
  값은 공고를 격리하지 않고 정규화가 사유를 로그에 남긴다. null을 예정 시각으로 채워 보여 주지 않는다.
- **품목 칸 밖의 품목 글자는 정규화 기록에만 남긴다(#1311).** eat-v8은 품목 내역(`ds_itemList.MLFD_CLASS_NM`)과 공동구매 학교 줄
  (`ds_schList.ITEM_GB_NM`)의 글자를 `itemWording`에 원문 그대로 싣는다. core 열과 mart 해석은 없다. 제품은 제목만 읽는다(ADR 0138).
- **`AwardDecision`은 revision당 0 또는 1이다.** 근거는 전수 리포트의 `multiple_award_rows = 0`이며,
  위반이 관측되면 두 행을 만드는 것이 아니라 격리한다.
- **낙찰 행은 명단 행을 FK로 가리키지 않는다.** `awarded_roster_ordinal`은 같은 revision 명단의 관측
  좌표다. 파티션 테이블을 참조하는 FK는 동작하지만 연도 추가 때마다의 `DETACH`/`ATTACH`와 씨름하게
  되므로 운영 절차의 단순함을 참조 무결성 위에 둔다. 대신 projector가 같은 트랜잭션에서 좌표의 존재와
  그 행의 판정 코드가 `002`인지 검증한다.
- **추첨 후보는 revision당 한 줄이고 배열 넷이 같은 자리끼리 후보 하나다**(#1293,
  [ADR 0134](../adr/0134-reserve-price-draw-and-opening-day.md) 결정 1). `core.reserve_price_draw`가 번호
  (`candidate_sequences`, 명단의 `draw_numbers`가 가리키는 코드), 기초금액 대비 배율(`candidate_ratios`), 금액
  (`candidate_amounts`)과 뽑힘 표시의 코드값 id(`selection_code_value_ids`, `eat:reserve-price-selection-flag`)를 갖는다.
  길이가 어긋나거나 빈 자리가 있으면 check 제약이 거절한다. 뽑힘은 원천 표시 그대로다. 업체가 고른 번호 수로 다시 세지 않고,
  예정가격(`planned_amount`)을 후보의 평균으로 채우지 않는다. 줄이 없으면 그 revision에서 추첨을 관측하지 못했거나, 표가 생기기
  전에 공개한 revision이라 옮기지 않은 것이다. 지난 공고는 가장 새 revision만 옮긴다(결정 2).
- **재발행은 upsert 멱등이다.** `on conflict ... do nothing` 뒤 기존 행을 읽어 값이 같은지 확인하고
  다르면 실패로 끊는다. 삭제-재삽입은 봉인된 발행물의 append-only 계약과 어긋나고 부분 실패가 현재
  공개 뷰를 비운다.

#### 원본 판정에는 "무효"가 없다

eaT 명단 행의 판정 코드 `BID_STT`는 레이크 전수 11,080,463행에서 `002`(낙찰)와 `005`(낙찰실패)
둘뿐이다. 소스는 "무효"도 "하한 미달"도 판정하지 않는다. 그러므로 정규화는 판정을 코드 그대로
보존하고 그 위에 상태를 만들어내지 않는다(규칙 3). 취소는 별도 필드 `WITHDRAWAL_YN`이며 판정 코드와
같은 축이 아니다.

화면과 mart의 "그날 하한"과 "하한 미만 수"는 관측이 아니라 **파생 계산**이다. 하한율
(`PLNPRCE_SUCBD_STD`)과 추첨으로 정해진 예정가격을 곱해 얻는 값이며, 그 비교로 센 행 수는
표본 수·코호트·계산 버전과 함께만 발표한다(규칙 7). `core`에 있는 것은 관측된 하한율
(`auction_revision.floor_rate`)뿐이고 이 파생값은 저장하지 않는다.

**예정가격 `0`은 금액이 아니라 미관측이다.** eaT는 추첨 전 공고의 `ELCTRN_BID_PLNPRC`를 빈 값이
아니라 `0`으로 보내고, 정규화는 그 관측을 보존하므로 `core.auction_revision.planned_amount`에는
`0.00`이 앉는다. 예정가격에서 파생하는 값 — 그날 하한 금액·비율, 투찰률 축 낙찰률, 하한 미만 수 —
은 예정가격이 **양수로 관측된** 회차에서만 만들고 그 밖에는 `null`이다. `0.0000`이라는 하한이나
"하한 미만 0건"은 관측이 아니라 거짓 사실이며, 화면은 그 회차를 "예정가격 미관측"으로 보이고 판정
분모에서 뺀다(규칙 3, EAT-74).

**예정가격과 기초금액이 다른 것을 센 회차는 기초금액 축으로 옮기지 않는다.** 예정가격 ÷ 기초금액이 0.5~2배 밖이면 그날
하한 비율과 투찰률 축 낙찰률은 `null`이다(2026-10-16 최신 개정본 1,885,705회차 중 198회차, `mart-r13`). 예정가격이 단가로
적힌 꼴이거나 원천 입력 오류(기초금액 430원)라 옮긴 값에 뜻이 없고, 그런 값 하나가 투찰률 열을 넘쳐 과거 기록 mart build 전체를
실패시켰다(EAT-365). 그날 하한 금액과 하한 미만 수는 예정가격 축이라 그대로 만들고, 행은 격리하지 않는다. 낙찰 사정률의 절댓값이 10,000 이상인 회차도
같은 까닭으로 투찰률 축 낙찰률만 `null`이다(회차 요약 `mart-r14`, 업체 회차 `mart-r15`).

**개찰한 공고의 투찰 값은 명단에 적힌 금액으로 보인다.** 내 투찰과 낙찰의 금액은 `core.bid_submission.effective_amount` 그대로이고 %는 그 금액 ÷
기초금액이다(장부 `auction-ledger-6`, #1604, ADR 0097의 정의와 같다). 낙찰 금액은 `award_decision.awarded_roster_ordinal`이 가리키는 명단 줄의 금액이고,
결정이 없으면 하한 위 최저 투찰의 금액이다. 원천 투찰률은 소수 셋째 자리에서 버린 값이라 투찰률 × 예정가격 ÷ 기초금액으로 되돌리면 %가 0~0.001 낮고 금액이
몇 원 다르다. 이 환산은 명단에 금액이 없을 때만 쓴다. 예정가격을 모르거나 단가로 적힌 회차는 금액이 있어도 %를 만들지 않는다. 하한 위아래와 낙찰 판정은
계속 투찰률과 하한율을 견준다. 버린 값이라 금액으로 견준 것과 답이 같다. 회차 요약의 `awarded_bid_rate`와 업체 회차의 `bid_base_rate`는 아직 투찰률을 옮긴 값이다(#1627).

#### 사정률의 값 범위와 정밀도 한계

- **사정률은 100을 넘는다.** `SAJEONG_PCT`는 투찰가를 예정가격으로 나눈 소스 계산값이라 예정가격을
  넘겨 투찰하면 100을 초과하고, 단가 입찰(낙찰 방식 `013`·`014`)에서 총액을 넣은 행은 훨씬 크게 튄다.
  ingestion v2와 공개 기관 이력의 `winRate`·`secondRate`는 100 상한 없는 `ObservedBidRate`
  (소수 3자리, 정수부 최대 12자리)로 보존한다. 하한율의 `BidRate`는 0~100을 유지한다
  ([ADR 0040](../adr/0040-observed-rates-in-organization-history.md)). **DB 표현은 `numeric(15,3)`이다** — `core`와
  `mart` 모두 같으며 [ADR 0033](../adr/0033-bid-submission-partitioning-and-supplier-core.md) §2가
  정했다.
- **사정률을 집계하면 낙찰 방식으로 코호트를 나눈다.** 낙찰 방식 코드
  (`ds_info.SUCBID_DCSN_MTH_CD`)는 8종이고 `003`이 99%다. `013`·`014`는 단가 입찰이라 같은 축의 값이
  아니다.
- **`BID_CALC_AMT`는 금액이 아닐 수 있다.** 명단 행의 44%가 1e13대 자리표시자이고 한 공고 안에서
  `K − EFT_ALL_AMT` 관계를 지킨다. 정규화는 이 값을 `submission.amount`에 관측 그대로 싣는다.
  [ADR 0041](../adr/0041-attempt-roster-read-and-observed-amount.md)에 따라 명단 읽기 화면은
  `EFT_ALL_AMT` 관측만 `submittedAmount`로 표시하고 부재는 null로 둔다. 원천 계산값은
  `sourceCalculatedAmount`로 별도 보존하며 금액×비율로 복원하지 않는다. 이 표시 정책으로
  기존 mart 계산이나 단가·계약액의 의미를 변경하지 않는다.
- **`awardedAt`은 날짜 정밀도다.** 원본 `SUCBD_DT`가 날짜만 오므로 낙찰 시각은 그날 자정 instant다.
  시각으로 정렬하거나 같은 날 안의 선후를 이 값으로 판단하지 않는다.

수치의 권위는 [2026-09-04 전수 재정규화 리포트](../evidence/normalization/2026-09-04-eat-v2-renormalization.md)
(계산 버전 `eat-v2-r3`, 표본 238,308)다.

### 3.5 BidWorkItem

사용자 운영 모델의 grain은 다음 unique constraint로 보호한다.

```text
unique(workspace_id, supplier_party_id, auction_attempt_id)
```

`recorded_value`는 사용자가 eatbid에 적어둔 판단이고, 실제 제출은 `BidSubmission`에서만
관측한다. “NeaT 입력 확인” 역시 사용자 확인 이벤트이지 source-observed submission이 아니다.

화면도 이 둘을 같은 이름으로 부르지 않는다. 결정 화면 흐름 차트의 “내 값”은 사용자가 URL에 놓은 입력이고
(`apps/web/src/app/(workspace)/auctions/[auctionId]/_model/flow-series.ts`), “실제 내 투찰”은 등록된 사업자의
`core.bid_submission` 관측이다. 실제 투찰을 같은 눈금에 올리려면 같은 회차 revision, 같은 낙찰 방식 코호트,
같은 분모(예정가격 기준 사정률)로 조회해야 한다. 분모나 revision이 다른 값을 한 계열로 그리면 사용자는
자기 제출이 아닌 숫자를 자기 제출로 읽는다.

#### 화면 장부 (`app.bid_display_record`)

서버가 오늘 투찰·공고 상세에 내보낸 방법별 추천 금액(이번 달 맞춤·전국 공식·아침 갱신의 1번·2번·한 장 — ADR 0093 배포 뒤로는 한 장만, 학습 맞춤의 공고별 한 장)의 기록이다
([ADR 0068](../adr/0068-bid-display-ledger.md)). 복기를 다시 지을 때 "그때 무엇이 보였는가"를 개찰 사실과 대조하는 권위다.

- **화면 숫자 그대로다.** 배수가 아니라 기초금액 대비 %와 그때 하한율을 남긴다. 사정률은 둘의 정확한 나눗셈이다(ADR 0066).
- 공고 번호는 `core.auction_attempt`를 가리키지만 FK를 걸지 않는다. FK 마이그레이션이 백필 투영의 쓰기 잠금과 부딪혀 배포를
  막기 때문이다(ADR 0068). 공고 행은 지우지 않으므로 끊긴 번호가 생기지 않는다.
- **grain은 (워크스페이스, 공고, 업체, 방법, 판, 하한율, 금액)이다.** 같은 값을 다시 내보내면 마지막 시각과 횟수만 고치고, 금액이나
  업체가 바뀌면 새 줄이다. 근거 열은 처음 내보낸 때의 것이다.
- **업체(`supplier_party_id`)는 업체 하나에 보인 값에만 채운다**(학습 맞춤과 그 업체가 물러선 맞춤. 규칙 줄은 /work·확장 모두 ADR 0093 배포 전까지 비어 있다). 계정 전체에 보인
  값(ADR 0093 배포 전의 전국 공식·이번 달 맞춤·아침 갱신)과 이 열이 생기기 전 줄은 비어 있다. 업체로 이어지지 않은 사업장이 받은 번호도 줄을 남기며 비어 있다. ADR 0093 배포 뒤로는 이 셋도 값 받는 사업장
  하나에 보이므로 그 업체를 채운다(업체로 이어지지 않은 받는 사업장이면 비어 있다). 빈 줄의 두 뜻은 판(`method_version`)으로 가른다. 한 계정의 사업장 여럿이 같은 금액을 받아도 업체마다 줄이
  갈려 중복 투찰을 업체 단위로 센다([ADR 0089](../adr/0089-account-pass-gates-values.md) 결정 5). 공고 번호처럼 FK는 걸지 않는다.
- **"내보냈다"이지 "넣었다"가 아니다.** 사용자가 eaT에 넣은 값은 `core.bid_submission` 관측만이 권위다. 장부와 개찰 명단을
  같은 이름으로 부르지 않는다.
- 장부 이전 기간을 다시 계산해 보이던 복기 응답(`getMyBidReview`)은 [ADR 0093](../adr/0093-recommended-value-one-business-per-auction.md)
  결정 7로 지운다. 그 뒤 이 표를 읽는 제품 코드는 없고 쓰기만 이어진다.
- 이번 달 선정이 V6라 낸 값은 방법 `segment-pick`, 판은 V6 상수표 판(`2026-12-05`)이고 업체를 채운다([ADR 0124](../adr/0124-value-model-month-selection-rule.md)). 선정이 B0라 낸 값은 물러선 맞춤과 같은 `market-pick` 줄이다.
- 학습 맞춤은 방법 `learned`, 판은 모형 sha256 앞 12자리다. 학습 맞춤 값이 없어 지금 계산식으로 물러선 줄은 실제로 보인 방법
  (이번 달 맞춤)으로 남는다([ADR 0076](../adr/0076-learned-pick-as-recommended-amount-engine.md) 결정 9).

#### 번호표 배정 (`app.value_split_assignment`)

사업자번호 하나가 공고마다 받은 추천 값이다([ADR 0148](../adr/0148-one-k2-value-list-per-notice-one-ticket-per-business-number.md),
[ADR 0156](../adr/0156-values-only-in-account-seat-region-and-one-ticket-set-per-notice.md)). 서버는 `split-3`만 쓰고 읽는다. 한 공고에 자리가 열린 고객 계정의 사업자번호 전부가 번호를 나눠 받는다.

- **값을 보이기 전에 쓰고, 고치거나 지우지 않는다.** 화면 장부는 응답 뒤에 남는 기록이라 이 표를 대신하지 못한다.
- **grain은 (공고, 기초금액, 사업자번호)다.** `business_number`는 등록과 같은 10자리이고 대조 키이지 식별자가 아니다. 기초금액이 정정되면 같은 배수로 만든 금액을 새 줄로 남긴다.
- **`workspace_id`와 `registered_business_id`는 이 공고가 열린 계정 가운데 그 번호를 먼저 등록한 계정과 그 등록이다.** 두 계정이 같은 번호를 등록해도 줄은 하나이고 두 계정이 같은 값을 읽는다.
- **금액과 순번은 공고 전체에서 겹치지 않는다.** (공고, 기초금액, 사업자번호) unique가 번호 하나에 둘째 장이 생기지 않게 하고, (공고, 기초금액, 금액)과 (공고, 기초금액, 순번)의 부분 unique 색인이
  서로 다른 고객 사이의 겹침까지 막는다. 계정 안에서만 나누던 앞 두 버전의 줄은 조건에서 뺀다. `assignment_sequence`는 그 공고에서 몇 번째로 배정한 값인가다(1부터).
- **처음 읽는 요청이 그 공고의 번호를 한꺼번에 쓴다.** 목록·상세·확장이 같은 관문(`DecideTicketValues`)에 묻고, 관문은 공고를 번호 순서로 잠근 뒤 다시 읽어 없는 번호만 더한다. 쓰기에 실패한
  공고는 값을 내지 않는다. 마감된 공고에는 쓰지 않는다. 목록을 계산하는 중인 계정은 빼고 쓰고, 그 계정은 목록이 생긴 뒤 다음 번호를 받는다.
- 번호를 받기 전에 업체 값을 본 번호는 화면 장부의 값을 마감까지 쓰고 이 표에 줄이 없다. 나머지 번호는 그 금액을 피한다.
- **이 표에 번호가 있다는 것은 그 고객이 값을 봤다는 뜻이 아니다.** 마감 뒤 화면은 이 계정의 화면 장부에 방식과 비율이 같은 줄이 있는 번호만 `마감 전에 본 값`으로 낸다(ADR 0156 결정 2).
- 차례는 공고가 올라온 시각, 등록·이용권 시각, K2가 있는지, 지난 투찰로만 정한다. 누가 언제 어느 화면에서 읽었는지와 언제 자리에 들었는지는 쓰지 않는다. 뒤에 들어온 사업장은 가장 큰 순번의 다음을 받는다.
- 번호의 값을 언제 고정하는지는 `value-split/domain/ticket-fixing.ts` 하나가 정한다. 지금은 처음 쓸 때다. 옮기려면(#1540) 유일 제약에 회차를 더해야 같은 순번의 값을 한 줄 더 쓸 수 있다.
- `ordering_bid_count`는 순서를 정할 때 센, 공고의 참가제한지역·품목에 넣은 투찰 수다(ADR 0148 결정 5).
- 권위 있는 값은 배수(`multiple_ten_thousandths`, 하한 기준액에 곱하는 0.0001 단위 정수)와 하한율이다. 금액은 여기서 같은 식으로 다시 나온다.
- `reason`은 `own`(자기 K2 그대로, 전국 규칙이면 첫 순위), `next`(목록에서 고른 다음 값), `carried`(기초금액이 정정된 공고에서 전에 받은 배수)다. 목록을 낸 업체는 `basis_supplier_party_id`,
  그 줄을 실제로 계산한 build의 시각은 `basis_observed_through`, 규칙의 버전은 `rule_version`에 남는다. 첫 칸이 아닌 값은 `method_version`에도 규칙 버전이 붙는다.
- **앞 버전이 쓰던 열과 제약은 남아 있다.** 등록 사업장마다 한 줄을 쓰던 `split-1`(ADR 0142)과 계정마다 나누던 `split-2`의 것이다. 번호를 비울 수 있는 버전은 `split-1`뿐이며 check가 막는다.
  `expected_win_ratio`, `first_expected_win_ratio`, `first_multiple_ten_thousandths`, `expected_round_count`는 `split-1`이 적던 기대 낙찰이고 지금 줄에서는 비어 있다. 지우는 일은 앞 버전 서버로
  롤백할 일이 없어진 뒤 따로 한다.
- 공고 번호와 업체 번호에 FK를 걸지 않는 까닭은 화면 장부와 같다.
- 지난 공고의 `eatbid 추천`은 묻는 계정이 번호를 본 공고면 그 배수로 낸다. 본 번호가 없으면 `mart.value_model_score_round`의 K2와 목록 `ticket_multiples`로, 묻는 계정의 사업장 가운데 그 공고에 실제로 넣은
  곳끼리 물을 때 나눈다(ADR 0148 결정 9, ADR 0156 결정 9). 그 답은 저장하지 않고 서버 process 안에만 24시간 둔다.
- 운영자의 `값 배정` 화면(`/admin/value-orders`)이 저장된 순서를 그대로 읽는다. 결과는 배정한 값이 아니라 개찰 명단에 적힌 그 사업장의 투찰로
  정한다. 순서와 차이는 고객 응답에 싣지 않는다.

**한 공고의 번호를 나눠 받을 사업장**은 서버 `procurement/shared/value-split/application/ticket-group.ts`가 정한다. 저장하지 않고 물을 때 정한다.

- 공고가 자리에 열렸고 이용권이 살아 있는 고객 계정을 고른다. 자리는 `app.account_seat`, 공고의 지역은 최신 개정본의 참가제한지역이다. 속도 점검 계정은 뺀다.
  체험 계정은 그 계정이 물을 때만 모든 고객 뒤에 세워 계산하고 저장하지 않는다(ADR 0159).
- 그 계정들에 지금 등록된 사업자번호마다 사업장 하나다. 여러 계정이 등록한 번호는 그 가운데 가장 먼저 등록한 계정의 사업장으로 본다. 뺐다가 다시 등록하면 `app.registered_business`에 새 줄이
  생기고 앞 줄이 남으므로, 뺀 줄까지 읽어 처음 등록한 시각으로 견준다.
- 묻는 계정이 누구인지는 쓰지 않는다. 필요한 사실은 `TicketStore.readOpenings`와 `readNumbers`가 계정 수와 상관없이 조회 한 번씩으로 읽는다.

#### 확장이 읽은 eaT 관측 (`app.business_eat_observation`)

브라우저 확장이 사용자 본인 eaT 세션의 공고 상세에서 읽은 그 업체의 eaT 판정(넣을 수 있음·사유)과 eaT가 가진 그 업체의
입찰금액이다([ADR 0078](../adr/0078-browser-extension-as-fourth-deployable.md) 결정 7, #272). eaT는 이 둘을 로그인한 업체 세션에만
준다.

- **사용자 맥락의 관측이라 `app`이다.** 공개 개찰 명단에서 온 제출 사실(`core.bid_submission`)과 합치지 않는다. 같은 금액이라도
  출처(사용자 브라우저 vs 공개 명단)와 시점(넣은 직후 vs 개찰 뒤)이 다르다. 실제 제출의 권위는 여전히 개찰 명단이다.
- **한 줄은 (등록 사업장, 공고, 판정, 사유, 금액)이다.** 같은 공고를 여러 번 열어도 내용이 같으면 마지막 시각과 횟수만 고치고,
  넣기 전과 넣은 뒤처럼 내용이 바뀌면 새 줄이다(`nulls not distinct` unique). 마감한 공고는 열린 공고에서 찾지 못해 남기지
  않는다. 시각은 Server 시계다.
- **금액은 eaT `ds_eftInfo.EFT_ALL_AMT`, 곧 eaT가 그 업체의 투찰로 가진 값이다.** 안 넣었으면 null이다. 사용자가 금액 칸에 치는
  중인 제출 전 값은 담지 않는다. 사유는 eaT `BID_LIMIT_RES` 글 그대로이며 우리 범주로 접지 않는다.
- 공고는 확장이 읽은 공고번호로 Server가 열린 공고 하나를 찾아 잇는다. 정확히 하나가 아니면 남기지 않는다(번호 글자를 저장하지
  않는다, AGENTS 2). 공고 번호에는 화면 장부와 같은 이유로 FK를 걸지 않는다.
- eaT 응답 원문, 사업자번호, 업체 이름은 받지도 남기지도 않는다. 누구의 관측인지는 등록 사업장 id와 세션이 말한다.

#### 계정 이용권 (`app.account_pass`, `app.account_pass_event`)

계정(workspace)이 값을 받을 수 있는 기간이다([ADR 0089](../adr/0089-account-pass-gates-values.md) 결정 1·2). 운영자 경로만 쓴다. 이용권이 있는 계정은 아래 계정의 자리에 열린 공고에서 값을 받는다(ADR 0156).

- **한 줄은 (계정, 기간 `[starts_at, ends_at)`, 발급·연장 사유, 입금자, 메모, 요청 id, 만든 운영자·시각, 취소 시각·운영자)다.** 끝은 KST
  0시이고 화면은 끝 − 1일을 만료일로 읽는다. 발급은 첫 줄, 연장은 앞 줄 끝에 이어 붙는 새 줄이다. 행을 지우지 않는다 — 취소는 취소 시각을
  채워 판정에서 빼고, 해지는 해지 시점 뒤의 모든 줄의 끝을 자른다(시작 전인 줄은 시작 시각으로 잘려 빈 기간이 된다).
- **한 계정의 취소되지 않은 기간은 겹치지 않는다.** 부분 `btree_gist` exclusion constraint `account_pass_no_overlap`이고, Drizzle이
  선언하지 못해 custom 마이그레이션 SQL에 있다. 쓰기는 계정 행을 `FOR UPDATE`로 잠근 transaction 안에서 하므로 제약은 마지막 방어선이다.
- **만든 운영자가 빈 줄은 판정 교체 전 이용권 옮기기(ADR 0089 결정 8)가 만든 줄이다.** 살아 있는 활성 시장 자리와 켜진 학습 맞춤 스위치를
  함께 가진 계정에, 그 자리들의 가장 이른 시작부터 가장 늦은 끝까지 시범 사유로 만든다. 운영자가 연 것이 아니라 취소 대상이 아니다.
- **변경 기록은 더하기만 한다.** 옮김·발급·연장·취소·해지를 누가 어떤 사유로 했는지와 바뀌기 전후의 끝을 남긴다. 발급·연장 사유
  (`payment·pilot·free·correction`)와 해지 사유(`refund·correction·other`)는 묶음이 달라 기록 종류별 check가 섞이지 않게 막는다.
  만료는 기간이 지나 저절로 일어나므로 기록하지 않는다(치우는 예약 작업을 두지 않는다).
- **일괄 연장의 요청 id는 계정마다 한 줄(부분 unique)이다.** 같은 id를 다시 보내면 이미 늘린 계정은 건너뛰고, 그사이 끝난 계정은 다시 주지 않는다.
- **운영자가 붙인 고객 이름은 `app.workspace.operator_name`(nullable)이다(#384).** 비어 있으면 대표 사업장(먼저 등록하고 빼지 않은
  사업장)의 eaT 상호를 읽을 때 만든다(admin-area §3.1). `workspace.name`의 기본값 `내 워크스페이스`를 표지로 쓰지 않으려고 열을 따로 뒀고,
  표시용이라 식별자·조인 키가 되지 않는다. 운영 고객 목록의 "이용 중"은 위 이용권 줄의 취소되지 않고 비지 않은 줄의 가장 늦은 끝으로 센다.

#### 계정의 사업장 칸 수 (`app.account_business_slot_change`)

계정이 사업장을 몇 곳까지 쓰기로 했는지의 권위다([ADR 0146](../adr/0146-account-business-slots.md) 결정 1~4). 운영자 경로만 쓴다.

- **한 줄은 (계정, 칸 수 1~50, 바꾼 운영자, 때)이고 더하기만 한다.** 지금 값은 그 계정의 가장 나중 줄이다. 줄이 없으면 정한 적이 없는 계정이고 0칸이나
  무제한으로 읽지 않는다. 바꾸기 전 값은 앞 줄에서 읽고 따로 저장하지 않는다.
- **칸 수는 등록도 값도 막지 않는다.** 등록된 사업장이 칸 수보다 많으면 운영 사건이 남을 뿐이다.
- 이용권을 새로 주는 줄과 같은 transaction에서 정한다. 이용 중인 계정의 연장, 취소, 해지는 칸 수를 바꾸지 않는다. 쓰는 쪽은 모두 계정 행을 `FOR UPDATE`로
  잠그므로 등록이 읽은 칸 수와 저장된 칸 수가 어긋나지 않는다.

#### 계정의 자리 (`app.account_seat`)

운영자가 어느 계정을 어느 지역과 품목에 넣었는지의 권위다([ADR 0152](../adr/0152-operator-places-accounts-in-region-item-seats.md)). 운영자 경로만 쓴다.

- **한 줄은 (계정, eaT 참가제한지역 code value, 품목 원자 code value, 넣은 때와 운영자, 뺀 때와 운영자)다.** 뺀 때가 비어 있으면 지금 든 자리다. 줄을 지우지 않으므로 이 표가
  바꾼 기록을 겸한다. 뺐다가 다시 넣으면 새 줄이다.
- **막는 것은 같은 계정이 같은 자리에 두 번 드는 일뿐이다(부분 unique).** 다른 계정과 겹치는 것은 막지 않고 운영자 응답에 싣는다. 고객 응답에는 자리도 겹침도 없다.
- **지역은 자리마다 대표 코드값 하나다.** 아홉 시도(서울, 부산, 대구, 인천, 광주, 대전, 울산, 제주, 세종)는 시도 `전체`, 나머지는 시군구 코드다. 광주는 `05000`이고 전남광주의
  광주 다섯 구 코드는 이 자리에 든다. 규칙은 `packages/domain`의 `geo/seat-area.ts`가 갖는다. FK는 `code_value`까지만 막으므로 체계와 단위 검사는 서버가 진다.
  품목은 `eatbid:auction-item` 원자만이고 `품목 제한 없음`은 받지 않는다.
- 기간, 상태, 결제 조건이 없다. 이용권이 끝나도 자리는 남는다.
- **앞으로 넣을 공고의 값은 이 자리의 지역에 열린 공고에만 나간다**([ADR 0156](../adr/0156-values-only-in-account-seat-region-and-one-ticket-set-per-notice.md)). 읽는 곳은 서버 `entitlement/shared/notice-seats`(공고가 자리에 열렸는가), 서버의
  번호표(한 공고의 번호를 누가 나눠 받는가), dataplane의 값 계산(어느 공고를 계산하는가) 셋이고, 자리의 품목은 값에 쓰지 않는다. 공고 목록과 기록과 분석은 자리로 막지 않는다.

#### 업체 목록 기준 (`app.operator_firm_list_rule_change`)

운영자가 전국 업체 목록을 나누고 거르는 기준의 권위다([ADR 0157](../adr/0157-firm-period-summary-and-operator-firm-list.md) 결정 4). 운영자 경로만 쓰고 더하기만 한다. 마지막 줄이 지금 기준이다.

- 기준은 많이 넣는 업체의 투찰 수, 견줄 수 있는 평균 낙찰 수, 적은 업체로 보는 평균 대비 몫, 요즘 넣는 업체로 보는 날수, 하한율에 곱하는 배수, 자리 하나에만 넣는 업체로 보는 몫,
  추천을 받을 수 있는 공고의 비율이 이보다 낮으면 빼는 몫(비워 두면 이 까닭으로 빼지 않는다), 목록에서 빼는 자리 지역(업체가 가장 많이 넣은 지역이 여기 들면 뺀다)이다. 저장소가 공개라 숫자를 코드와 문서에 적지 않는다.
- 줄이 없으면 정하지 않은 것이다. 기본값으로 메우지 않고, 목록은 수만 내고 업체를 나누지 않는다.

#### 업체와의 통화 (`app.operator_call`, `app.operator_firm_hold`, `app.operator_call_list_entry`, `app.operator_call_script_change`)

운영자가 업체와 통화한 기록의 권위다([ADR 0158](../adr/0158-operator-firm-calls.md)). 운영자 경로만 쓰고 dataplane에 열지 않는다.

- **통화 한 줄은 (업체, 운영자, 시작, 끝, 결과, 들은 점, 메모로 쓴 연락 기록)이다.** 끝이 비어 있으면 열린 통화이고 업체마다 하나, 운영자마다 하나다. 끝났는데 결과가 없으면 결과를
  남기지 않고 나간 통화다. 이것은 연락으로 세지 않는다.
- **업체의 마지막 연락은 결과를 남긴 통화와 `app.operator_note`의 전화·문자 기록 가운데 늦은 것이다.** 한쪽만 읽으면 메모 없이 끝낸 통화나 통화 화면을 거치지 않은 연락이 빠진다. 결과는 늦게 남길 수도
  있어 통화는 시작한 때로 읽는다.
- 맡은 사람과 목록은 지금 값만 있다. 사흘이 지난 맡기와 한 시간이 지난 열린 통화는 지우지 않고 읽을 때 가른다.
- 통화하면서 보는 글은 더하기만 한다. 저장소가 공개라 글을 코드와 문서에 적지 않는다.
- 통화는 전화를 건 번호의 출처를 적는다. 번호 자체는 적지 않는다. 거절한 업체의 번호와 틀린 번호는 결과를 남길 때 지운다(아래 전화번호 칸). 나머지는 마지막 연락 뒤 1년까지 둔다(ADR 0158 결정 6).

#### 시장 자리와 공고 배정 (`app.market_seat`, `app.auction_amount_assignment`)

> 지금은 값 판정에 쓰지 않는다. 값을 받는 조건은 이용권과 위 계정의 자리다(ADR 0089, ADR 0156). 아래 표에 쓰는 API는 부르는 화면이 없고(#759), 자리는 위 `app.account_seat`이
> 대신한다(ADR 0152 결정 2).

추천 금액을 받을 권리는 시장 자리이고, 공고 하나의 금액은 워크스페이스 한 곳만 받는다([ADR 0071](../adr/0071-market-seat-and-auction-amount-assignment.md),
[PDR-0010](../product/decisions/0010-market-seat-pilot-operation.md)).

- **자리 한 줄은 (워크스페이스, eaT 참가제한지역 code value, 품목 code value, 기간)이다.** 기간은 `starts_at`·`ends_at`이고
  겹침은 `tstzrange(starts_at, ends_at)`, 곧 반열림 `[시작, 끝)`으로 판정한다. 상태는 선점·활성·되찾기·제안 넷이며 네 상태 모두
  같은 자리를 막는다. 선점의 끝은 선점 마감 시각이라 치우는 작업 없이 저절로 풀린다. 회수·취소는 행을 지우지 않고 끝을 자른다.
  품목 칸(`item_code_value_id`)은 `eatbid:auction-item` 원자 하나이거나 `eat:main-item-restriction`의 `N`("품목 제한 없음") 하나다.
  FK는 `code_value`까지만 막으므로 체계 검사는 자리를 만드는 운영자 경로가 진다([ADR 0072](../adr/0072-main-item-restriction-as-seat-item.md)).
- **우선권 시작일(`priority_started_at`)은 기간 시작과 따로 둔다.** 연장과 24시간 안의 되찾기로 바뀌지 않으며, 한 공고에 걸친
  자리가 여럿이면 이 시각이 이른 자리가 맡는다.
- **사업자번호 claim(`app.seat_business_claim`)은 같은 번호가 같은 기간에 다른 워크스페이스에 묶이지 못하게 한다.** 등록
  (`registered_business`)만으로는 줄이 생기지 않고 자리를 잡을 때만 생기므로, 등록의 전역 선점을 막은 ADR 0032 §7과 부딪히지 않는다.
- **겹침 금지 둘은 `btree_gist` exclusion constraint다**(`market_seat_no_overlap`, `seat_business_claim_one_workspace`). Drizzle이
  선언하지 못해 custom 마이그레이션 SQL에 있고, 확장은 `app` 스키마에 둔다. 통합 테스트가 두 제약이 살아 있는지 지킨다.
- **자리 변경 기록(`app.market_seat_event`)은 더하기만 한다.** 선점·활성화·연장·회수·해제·되찾기·제안·정정을 누가(비면 시스템)
  어떤 사유로 했는지와 바뀌기 전후의 끝을 남긴다. 만료는 기간이 지나 저절로 일어나므로 기록하지 않는다.
- **공고 배정은 "누가 받을 자격이 있었나"의 권위다.** 자리와 공고에서 다시 계산할 수 없어(자리가 잘리고 정정공고가 오면 같은
  계산이 다른 답을 낸다) `app`에 둔다. 공고마다 `superseded_at`이 빈 줄은 하나(부분 unique)이고, 넘김·확정·정정은 이전 줄을 닫고
  새 줄을 더한다. 판정에 쓴 개정본 관측 번호, 규칙 판, 후보 자리 번호 전부를 남긴다. 공고 번호에는 화면 장부와 같은 이유로 FK를
  걸지 않는다.

#### 학습 맞춤 스위치 (`app.learned_pick_enablement`)

옛 권위였다([ADR 0076](../adr/0076-learned-pick-as-recommended-amount-engine.md) 결정 7). 2026-12-10부터 값·장부·운영자 표지·감시 어디에서도
읽지 않고 쓰는 API도 없다(ADR 0090 결정 10, #628). 표는 이력으로 남긴다(ADR 0089 결정 3). 아래는 그 표의 옛 규칙이다.

- **한 줄은 (워크스페이스, 업체 `supplier_party_id`, 켠 시각·운영자, 끈 시각·운영자)다.** 행을 지우지 않고, 끄면 그 줄의 끈 시각을
  채운다.
- **워크스페이스마다 켜진 줄은 하나다(부분 unique).** 학습 맞춤은 업체 하나의 한 장만 연구에서 검증됐고, 같은 집 두 장은 서로
  자리를 메울 수 있다(ADR 0071의 1.53배 → 1.01배와 같은 이유).
- **업체 번호는 등록 연결의 사본이 아니라 운영자가 고른 대상이다.** 등록의 core 연결은 저장하지 않고 읽을 때 파생한다(ADR 0032 §7).
  켤 때 운영자 경로가 그 워크스페이스의 등록 사업자 하나가 서버 대조로 그 업체에 이어지는지 확인하고, 읽을 때 서버가 다시
  대조해 끊겼으면 지금 계산식으로 물러선다.
- **이 표는 더 이상 값 계산 대상이 아니다(#379).** 계산 대상은 아래 계산 대상 view가 정한다. 장부의 이용권 판정은 개찰 달의 이용권과
  장부 줄 시각(개찰 시각)의 값 받는 업체(학습 지정 이력으로 되짚는다, #628)가, 값 지연 감시는 계산 대상 view가 대신한다.

#### 학습 지정과 연결 계정 결정 (`app.learned_pick_designation`, `app.business_number_link`)

[ADR 0089](../adr/0089-account-pass-gates-values.md) 결정 3·4가 스위치를 값 판정에서 빼면서 둔 두 표다. 운영자 경로만 쓴다. 값 판정은
#377부터 학습 지정 표를 읽는다. 연결 계정 결정 표는 이제 아무도 읽거나 쓰지 않는다. 번호를 묶던 코드와 API는 #1594가 지웠고(ADR 0156), 표는 앞 버전 서버로 롤백할 때와 지난 기록을 위해 남긴다. dataplane 계산 대상도 #379부터 학습 지정을 읽는 view다(아래).

- **학습 지정은 (계정, 업체, 정한 시각·운영자, 까닭, 닫은 시각·운영자, 닫게 한 연결 결정)이다.** 계정마다 지금 줄 하나(부분 unique)이고,
  바꾸면 앞 줄을 닫고 새 줄을 쓴다. 기록이 없는 계정은 그 계정이 값을 받는 첫 등록 사업장의 업체가 학습 업체이므로, 표에는 그 기본과
  다른 지정만 남는다. 까닭은 운영자 지정·옛 스위치 옮김(마이그레이션이 켜진 스위치 줄을 켠 시각·운영자 그대로 옮긴다)·연결 결정을
  무르며 되살림 셋이다. 되살림과 닫게 한 연결 결정은 #1545 전에 생긴 줄에만 있다.
- **연결 계정 결정은 (사업자번호, 계정, 정한 시각·운영자, 처음/바꾸기, 취소 시각·운영자)이다.** 번호마다 줄이 쌓이고 지금 결정은
  취소되지 않은 가장 나중 줄이다. 다른 계정의 등록은 지우지 않는다 — 등록 유일성이 계정 안에서만 걸려 지우면 다시 등록할 수 있다.
- 계정의 학습 업체를 정하는 규칙은 서버 `procurement/application/account-learned-firm.ts`가 소유한다.
- **값 판정(#377, #473에서 고침):** 같은 번호가 다른 계정에 있어도 값을 막지 않는다. 이용권 계정은 등록한 업체 값을 모두 받고
  이용권 발급·연장도 막지 않는다. 운영자는 고객 화면 사업장 줄에서 같은 번호 고객을 보고 사업장을 빼거나 이용권을 해지한다.
  다시 막을 기준은 ADR 0089 결정 3에 있다.
- **계산 대상 view(`app.learned_pick_value_target`, #379, #827):** 이용권이 지금 살아 있는 계정(`[시작, 끝)`, 취소 안 됨)의 업체로 이어진
  등록 사업장마다 한 줄(계정, 등록 사업장, 업체, 늘 `registered`인 `source`, `target_since`)이다(ADR 0118). 사업자번호는 서버와 같은 두 표기 정확 대조로 업체에 잇고, 업체가 둘
  이상이거나 아직 관측되지 않은 번호는 건너뛴다. 같은 번호가 다른 계정에 있어도 빼지 않는다(#473). 표가 아니라 view인 이유는 등록 뒤
  처음 관측된 업체와 기간이 끝난 이용권이 쓰기 없이도 다음 읽기에 반영돼야 해서다. dataplane은 업체를 중복 없이 골라, 그 계정이 지금 든 자리의 지역에 열린 공고만 계산한다. 자리가 없는 계정의 업체는
  view에 있어도 계산하지 않는다(ADR 0156 결정 14).
- **사업장마다의 값(ADR 0118·0148·0156):** 자리에 열린 공고에서 등록 사업장은 모두 위 번호표의 값을 받는다. 순서는 K2 → 전국 규칙 둘이고, 한 공고의 사업장은 계정이 달라도 서로 다른
  금액을 받는다. 같은 사업자번호는 어느 계정에서 봐도 같은 값이다.
- **값 모델 V6(ADR 0122, 2026-12-16, 계산만):** 서버가 B0와 같은 업체 자기 공고 창에서 기초금액 대역 × 예상 참여 수 대역 칸마다 따로 고른
  공고별 배수다. 예상 참여 수는 대상 달 앞 석 달 전국 하한 90% 공고의 참여 수 평균(기관 → 참가제한지역 → 공고지역 → 전체)이라 입찰 시점에
  관측 가능하다. 저장하는 표가 없고 core에서 매번 계산한다. 고객 값 차례에는 들지 않는다 — 업체·달 성적과 선정이 정해질 때 그 ADR이 넣는다.

#### 확인 대상 (`app.value_check_target`)

운영자가 고객이 아닌 업체의 지난 12달 성적(실제 값 대 B0·K2)을 보려고 넣는 줄이다(ADR 0090 결정 6·8). 업체는 서버가 사업자번호를
`registered-business-queries.ts`와 같은 두 표기 정확 대조로 `core.supplier_party`에 이어 정하고, 관측되지 않았거나 둘 이상을 가리키는
번호는 넣지 않는다. 넣은 사람·시각·까닭(1~200자)과 뺀 사람·시각을 남기며 업체마다 확인 중인 줄은 하나다(부분 unique). 업체 번호에
외래키를 두지 않는 이유는 app이 core 수명에 묶이지 않게 하려는 것이다(다른 app 표와 같다).

재생 기간 `period_months`(12·24·36, 기본 12)는 운영자가 영업 상담에서 고른 끝난 달 수다(#1041, 사장님 2026-12-17). dataplane은 같은 업체의
값 받는 갈래(12)와 견줘 긴 쪽으로 재생하고, 12달씩 끊어 덩이마다 같은 18달 창으로 읽는다. 더 긴 기간은 빼고 다시 넣어 고른다.
값 받는 업체의 이번 달 선정은 기간과 상관없이 성적 끝 12달에서 정한다.

계산 상태(대기·계산 중·끝·실패)는 열로 두지 않는다. dataplane은 app에 쓰지 않으므로 서버가 `mart.value_model_score_target`과
`mart.build`에서 파생한다 — 활성 성적에 그 기간을 담은 줄이 있으면 끝, 그 대상을 새로 계산하던 가장 늦은 build가 `building`·`verified`면 계산 중,
`failed`면 실패, 없으면 대기다. DB 일시 오류로 실패한 대상은 모두 세 번까지 저절로 다시 계산되고, 그 밖의 실패는 다음 달이 되거나 운영자가 빼고
다시 넣어야 다시 계산된다(ADR 0123 2026-12-24 보완).

#### 운영 사건 (`app.operator_event`)

운영자에게 알릴 사건의 권위다([ADR 0089](../adr/0089-account-pass-gates-values.md) 결정 10). 서버가 사건이 일어난 쓰기와 **같은 transaction**에서
한 줄을 더하고, 15분 감시가 읽어 텔레그램으로 보낸다. 서버는 텔레그램 토큰도 스케줄러도 갖지 않는다(AGENTS 9).

- **한 줄은 (계정 `workspace_id`, 사건 종류, 시각)과 그때 굳힌 사실이다.** 사실은 사업자번호 앞 3자리, 그때 eaT가 붙인 상호(미관측이면
  비움), 같은 번호를 살아 있는 등록으로 가진 다른 계정 번호, 이용권을 쓴 뒤 그 계정의 살아 있는 기간 가운데 가장 늦은 끝이다. 감시가
  나중에 계정 상태를 다시 읽으면 그 사이 바뀐 값이 섞이므로 쓰는 순간 굳힌다. 행은 고치지도 지우지도 않는다.
- **종류는 넷이다.** `customer_registered`(계정의 첫 사업장 등록, 계정마다 한 번 — 부분 unique), `account_pass_changed`(이용권 발급·연장·
  취소·해지), `customer_dismissed`(운영자가 `새 고객에서 빼기`를 누름), `business_slots_exceeded`(등록을 마친 사업장 수가 칸 수보다 많음, 넘은 채로 한 곳을
  더 등록할 때마다 한 줄).
- **`business_slots_exceeded`만 두 수를 담는다.** 그 순간의 등록된 사업장 수(`active_business_count`)와 칸 수(`business_slots`)이고, 다른 종류는 두 열이
  비어 있다. 이 종류에는 상호, 사업자번호 앞자리, 같은 번호의 다른 계정을 담지 않는다(배열 열은 빈 배열). DB check가 지킨다.
- **사용자가 넣은 글(주소·전화번호·고객 이름)·Google 이름·메일 열을 두지 않는다.** 텔레그램으로 나가는 표라 실을 길을 처음부터 없앤다.
- 같은 사건을 두 번 보내지 않는 근거는 `monitoring.notification.operator_event_id`다(FK 없음 — 감시 원장이 사용자 작성 상태 표의 수명에
  묶이지 않게 한다).

#### 운영자 최근 본 업체 (`app.operator_recent_firm`)

운영자가 오늘 투찰을 업체 눈으로 둘러볼 때(#251) 고른 업체를 운영자 계정마다 남긴 칩 목록이다. 운영자 경로만 쓴다.

- **한 줄은 (운영자 `principal_id`, 업체 `supplier_party_id`, 마지막으로 고른 시각)이다.** 다시 고르면 시각만 바꾸고, 열 개를
  넘으면 같은 transaction에서 오래 안 본 줄을 지운다. 사용자 작성 상태지만 업무 사실이 아니라 화면 편의라 지워도 잃는 사실이 없다.
- 업체 번호는 `core.supplier_party`를 가리키지만 FK를 걸지 않는다. 화면 장부와 같은 이유다. 업체 존재는 남기는 문장이 같은
  자리에서 본다 — 없는 업체면 넣을 행이 없다.
- **둘러보기는 이 표만 쓴다.** 화면 장부·공고 배정·등록 사업장은 둘러보기에서 읽지도 쓰지도 않는다. 둘러보기는 넣을 값의
  출처가 아니라 운영자 점검 화면이라, 장부에 남기면 요청자 워크스페이스가 받지 않은 다른 업체의 값이 받은 값처럼 남는다(ADR 0071
  결정 3·9의 보완).

#### 업체 검색 하루 횟수 (`app.firm_search_usage`)

고객이 업체 이름으로 다른 업체를 찾는 검색(`searchFirms`, #936)의 계정별 하루 횟수다([ADR 0099](../adr/0099-firm-lookup-reads-firm-round-mart.md)
결정 6의 계정당 횟수 한도).

- **한 줄은 (계정 `principal_id`, KST 날짜, 센 횟수)다.** 새 검색(첫 쪽)마다 한 줄을 원자적으로 올리고 상한에 닿으면 올리지 않고 429로
  닫는다. 같은 검색의 다음 쪽은 세지 않는다. 날짜가 바뀌면 새 줄이라 KST 0시에 다시 열린다.
- **검색어는 담지 않는다.** 무엇을 찾았는지의 기록(ADR 0099 결정 6의 90일 검색 기록)은 보관·열람 경계를 먼저 정할 다른 일이다.
- 지나간 날의 줄은 지워도 잃는 사실이 없다. 화면 편의가 아니라 남용 방지의 셈이다.

#### 결과 확인 커서 (`app.result_seen_cursor`)

홈이 '결과가 새로 나옴'을 판정하려고 workspace의 사람마다 남기는 마지막 확인 시각이다([ADR 0129](../adr/0129-home-aggregate-seen-cursor-and-web-motion.md)
결정 2). 이 커서보다 늦게 발행된 내 결과가 있으면 새로 나온 것이다.

- **한 줄은 (`workspace_id`, `principal_id`, `seen_through`, `updated_at`)이다.** 키가 `app.workspace_membership`의 쌍을 가리키는 FK라
  속하지 않은 workspace의 커서는 저장되지 않고, 구성원이 빠지면 함께 지워진다. 사람 단위로만 두면 한 workspace를 본 것이 다른
  workspace의 결과까지 확인한 것이 되고, workspace 단위로만 두면 다른 구성원이 본 결과가 내게서 사라진다.
- **`seen_through`는 우리 수집이 결과를 발행한 시각이다.** 홈 응답이 준 "보인 새 결과 중 가장 늦은 발행 시각"을 `markMyResultsSeen`으로
  받는다. 브라우저 시각도 eaT가 명단을 올린 시각도 아니다.
- **커서는 뒤로 가지 않고 서버 시각보다 앞서지 않는다.** upsert 한 문장의 조건이 더 늦은 시각만 남기므로 같은 쌍이 동시에 보내도 한 줄이다.
  요청이 주입된 Clock의 지금보다 늦으면 지금으로 자르고 마이크로초 아래는 버린다. `updated_at`은 커서가 마지막으로 움직인 서버 시각이다.
- 결과(회차)마다 줄을 두지 않는다. 판정에 쓰는 것은 마지막 확인 시각 하나다. 홈 집계는 읽기 port(`RESULT_SEEN_CURSOR_READER`)만 받는다.

#### 운영자 연락처·고객 이름과 전화번호 (`app.operator_contact_setting`, `app.workspace_contact_phone`)

고객 화면의 `입금 확인 전`·만료·`연장 문의` 자리에 보일 운영자 전화번호와 입금 계좌, 그리고 계정마다 남긴 고객 이름과 전화번호다
([ADR 0089](../adr/0089-account-pass-gates-values.md) 결정 7, [ADR 0144](../adr/0144-signup-requires-contact-and-business.md)).

- **운영자 연락처는 서비스 전체에 한 줄이다.** 키 열 `singleton`이 언제나 참이라 두 번째 줄이 생기지 않는다. 줄이 없으면 운영자가
  아직 넣지 않은 것이고 고객 쪽은 연락처·계좌 줄을 그리지 않는다. 운영자 경로(`OperatorGuard`)만 쓰고, 바꾼 운영자와 시각을 남긴다.
- **계좌는 은행·계좌번호·예금주 세 칸이 함께 있거나 함께 비어 있다**(check). 금액 칸은 두지 않는다 — 요금이 정해지지 않았다.
- **번호와 계좌는 코드·환경 변수·시드에 넣지 않는다.** 운영자가 `/admin/settings`에서 넣는다.
- **고객 전화번호는 워크스페이스마다 많아야 한 줄이다.** 가입 화면(#698)이 나간 뒤의 새 계정은 가입할 때 반드시 받는다(ADR 0144). 지우면 줄을 지운다 — 지운
  번호를 남길 업무 이유가 없다. owner만 바꾼다.
- **이름(`contact_name`)은 그 번호로 전화해 찾을 사람이다.** 번호와 같은 행이라 번호를 지우면 함께 지워지고, 번호만 바꾸면 그대로다. 이름을 받기 전에
  만든 계정은 비어 있다. Google 이름(`app.auth_user.name`)이나 운영자가 붙인 `app.workspace.operator_name`과 서로 채우지 않는다.
- 전화번호는 하이픈 넣은 canonical 꼴(`010-1234-5678`, 안심번호는 `0507-1234-5678`)로 저장한다. 꼴은 `packages/contracts`의 `PhoneNumberText`가 정하고 DB check는
  비었는지만 본다.
- 이름과 전화번호는 로그와 `app.operator_event`(텔레그램 알림의 원천)에 남기지 않는다.

#### 약관 동의 (`app.terms_consent`)

사람(`principal_id`)이 어느 약관에 언제 동의했는지의 기록이다(ADR 0144 결정 7).

- **한 행은 (`principal_id`, `terms_effective_date`, `consented_at`)이고 키는 앞의 둘이다.** 약관은 시행일로 구분하고, 약관이 바뀌면 새 행이 생긴다. 행을
  고치거나 지우지 않는다.
- 지금 시행일은 `packages/contracts`의 `currentTermsEffectiveDate` 하나다. `/terms` 화면과 가입 명령이 함께 읽고, 다른 시행일의 동의는 저장하지 않는다.
- 가입 정보를 필수로 받기 전에 만든 계정에는 이 기록이 없다. 동의한 것으로 채우지 않는다.

#### 운영자 연락 기록과 다시 연락할 날 (`app.operator_note`, `app.operator_follow_up_change`)

운영자가 고객(워크스페이스)이나 업체와 연락한 줄과, 그때 정한 다음 연락 날의 바뀜 이력이다(#695). 운영자 경로(`OperatorGuard`)만 쓴다.

- **한 줄의 대상은 고객 하나이거나 업체 하나다**(check `one_target`). 고객은 `app.workspace` FK, 업체는 `core.supplier_party`를
  가리키되 FK를 걸지 않는다 — 운영자 최근 본 업체와 같은 이유이고, 업체 존재는 남기는 문장이 같은 transaction에서 본다.
- **연락 방법은 `phone`·`message`·`memo` 셋이고 글은 1~1000자다.** 남긴 운영자와 시각을 함께 남긴다.
- **같은 `request_id`는 한 줄이다**(unique). 느린 망에서 남기기를 다시 보내도 줄이 늘지 않고, 같은 번호를 다른 대상에 쓰면 거절한다.
- **숨기기는 지우지 않는다.** `retracted_at`·`retracted_by_principal_id`를 함께 채우고(check), 응답은 숨긴 줄의 글을 빼고 시각만 준다.
- **다시 연락할 날은 바뀜 이력의 마지막 줄이다.** 날을 바꾼 기록만 `app.operator_follow_up_change`에 한 줄(날 또는 null=끝)을 남기고
  그 기록 번호를 가리킨다. 대상마다 advisory lock을 잡고 현재 날을 읽은 뒤 쓴다. 잡힌 날이 오늘이거나 지났는데 `그대로`면 거절하고,
  지난 날로 정하는 것도 거절한다(KST 날짜 기준).
- 고객 목록 검색은 숨기지 않은 고객 연락 기록의 글도 본다.

#### 업체 영업 안 함과 업체 전화번호 (`app.sales_decline_change`, `app.operator_firm_phone_source`)

운영자가 영업할 업체에 남기는 두 사실이다(#712, ADR 0094 결정 2·3). 운영자 경로만 쓰고, 업체(`core.supplier_party`)는 번호로만 가리킨다.

- **`영업 안 함`은 바뀜 이력의 마지막 줄이다.** 업체마다 가장 큰 `sales_decline_change_id` 줄이 지금 값이고, 켤 때만 사유(1~200자)가
  있다(check). 켜는 줄은 같은 거래로 그 업체의 다시 연락할 날을 비운다(`operator_follow_up_change` null 한 줄, 연락 기록과 같은 업체 잠금).
  켜진 동안 업체 연락 기록은 새 날을 받지 않는다. 업체의 사실이라 그 업체가 고객이 되거나 끝나도 그대로다.
- **업체 전화번호는 업체와 출처마다 한 줄인 현재값 표다**([ADR 0160](../adr/0160-firm-phone-numbers-per-source.md)). 이력은 두지 않는다. 전화에 쓰는 번호는 `chosen_at`이 있는 줄이고 업체마다 많아야
  하나다. 번호가 없는 줄은 지운 칸이고 까닭(`wrong-number`·`refused`·`removed`)만 남는다. 서버는 줄이 없는 칸에만 번호를 넣으므로 지운 줄을 치우면 안 된다. 서버가 넣는 출처는
  조달청 등록 정보(`procurement-registry`)와 인허가 공개 자료(`food-sales-permit`)이고 `saved_by_principal_id`가 null이다. 저장은 계약의 정본 꼴이고, 검색은 읽을 때 숫자만 남겨 비교한다. 옛 표 `app.operator_firm_phone`은 다음 배포에서 지운다.
- `연락함`은 저장하지 않는다. 숨기지 않은 업체 연락 기록이 있으면 연락한 것이다.

### 3.6 Principal과 Workspace identity

인증 제공자의 계정 식별자와 eatbid application identity를 분리한다.

- `Principal`: eatbid 내부 행위 주체. 내부 PK는 `principal_id bigint`다.
- `IdentitySubject`: `(provider, issuer, subject)` 인증 식별자를 `principal_id`에 연결한다.
- `Workspace`: 내부 PK `workspace_id bigint`를 사용한다.
- `WorkspaceMembership`: `(workspace_id, principal_id)`와 role/permission 상태를 가진다.

Better Auth 같은 provider가 문자열 user ID를 요구해도 그 값은 provider-owned auth table과
`IdentitySubject.subject`에만 남는다. workspace, supplier, work item 등 application 관계가 그 문자열을
FK로 사용하지 않는다. 그린필드 이전 `packages/shared`가 들고 있던 문자열 user/workspace schema는 목표
DDL이 아니었고, 두 번째 Drizzle 권위를 없애기 위해 package째 제거했다(ADR 0009).

첫 application DDL은 `app.principal`, `app.identity_subject`, `app.workspace`,
`app.workspace_membership`만 만든다. 네 테이블의 PK/FK는 모두 PostgreSQL bigint이고,
`identity_subject`만 `(provider, issuer, subject)`를 보존해 bigint `principal_id`에 연결한다.
API role은 이 application-owned 테이블만 읽고 쓸 수 있으며 schema 생성 권한은 갖지 않는다.

**계정은 가입 command 하나가 만든다.** 혼자 쓰는 사용자에게 조직 생성 화면을 먼저 보이지 않되 관계는
그대로 둔다. `initializeCurrentAccount`가 `principal`·`identity_subject`·`workspace`·`owner` membership·기본
워크스페이스 관계와, 가입할 때 받은 약관 동의·연락처·첫 사업장을 같은 트랜잭션으로 만든다. 안전해야 할 세션
조회(GET)가 행을 만들지 않게 하기 위한 것이다. 동시 요청 두 건이 워크스페이스를 둘 만들지 않는 것은
`principal_default_workspace`의 키가 막는다. 애플리케이션 선검사만으로는 서로의 미커밋 행을 보지 못해 막을 수
없다. `role`은 `owner|member` check로 좁힌다. 상세는
[ADR 0032](../adr/0032-authentication-and-authorization-boundary.md) §3·§8과
[ADR 0144](../adr/0144-signup-requires-contact-and-business.md)를 따른다.

**운영자 권한은 `app.operator_grant`의 부여·회수 이력이다.** principal의 boolean 열이 아니라 행마다 대상
`principal_id`, 부여자 `granted_by_principal_id`, `granted_at`, `reason`, 회수 시각 `revoked_at`을 남기고, 회수는 행을
지우지 않고 `revoked_at`을 채운다. 살아 있는 부여는 `(principal_id) where revoked_at is null` 부분 unique로 사람마다
하나다. 이 표를 처음 읽는 것은 추천 투찰가 조회(`getAuctionBidPosition`, [ADR 0062](../adr/0062-recommended-bid-in-scope.md))이며,
부여 절차는 [운영자 권한 runbook](../operations/operator-grant.md)이 소유한다.

**계정의 종류는 `app.workspace.kind`다([ADR 0151](../adr/0151-speed-probe-account-with-read-only-session.md)).** 가입이 만드는 계정은 모두
`customer`이고, `probe`는 배포마다 화면 속도를 재는 점검 계정 하나뿐이다(부분 unique). 고객을 세거나 고르는 조회와 번호의 주인을 정하는 조회는
`customer`만 읽는다. 점검 계정에는 이용권 줄을 만들지 않고 이용권 판정에서 통과시키며, 점검 세션으로 연 화면은 `app`에 업무 자료를 저장하지 않는다.
`trial`은 고객과 같은 값을 보며 점검하는 체험 계정 하나다([ADR 0159](../adr/0159-trial-account-for-customer-view-checks.md)). 이용권, 자리, 등록 사업자번호를
고객과 같은 표에 두고 값 계산 대상에도 들지만, 고객을 세거나 고르는 조회와 저장하는 번호에는 들지 않는다.
세션이 읽기 전용인지는 `app.auth_session."readOnly"`에 있고 서버만 정한다.

JSON은 bigint를 직접 표현하지 못하므로 HTTP path/response에서는 내부 ID를 선행 0 없는 양의 10진 문자열로
인코딩하되 PostgreSQL signed bigint 최대값 `9223372036854775807`을 넘지 않는다. presentation boundary가
이를 bigint로 변환하며 application/domain과 DB 관계는 계속 bigint다. `Number`로 변환하지 않고
`MAX_SAFE_INTEGER`를 넘는 ID와 signed 최대값/초과값을 계약 테스트로 검증한다. 상세 결정은
[ADR 0018](../adr/0018-application-identity-and-id-wire-format.md)을 따른다.

첫 canonical read인 `GET /api/v1/auctions/{auctionId}`는 `AuctionAttempt` bigint ID로 최신 revision을
찾는다. 응답은 source payload나 DB row를 노출하지 않고 revision ID, nullable 시각/금액,
`source_system`, external source ID, observation/normalized-record bigint ID, content hash를 bounded provenance로
제공한다. external source ID는 근거 필드이지 URL/관계 키가 아니다.

## 4. 코드 체계

### 4.1 범용 구조

- `CodeScheme`: 소유기관, namespace, 설명, 버전 정책, 유효기간 정책
- `CodeValue`: scheme 내 원본 code, 활성 기간, 내부 ID
- `CodeLabelObservation`: 시점·출처별 라벨. 라벨 변경을 정체성 변경으로 보지 않는다.
- `CodeMapping`: 서로 다른 scheme 값 간의 명시적 관계와 근거·유효기간·확신 상태
- `ExternalIdentifier`: 도메인 엔터티와 source-scoped code를 연결

`CodeMapping`은 동등성뿐 아니라 `broader`, `narrower`, `overlaps`, `successor` 같은 관계를
표현할 수 있어야 한다. 행정구역 개편을 문자열 치환으로 처리하지 않는다.

### 4.2 반드시 분리할 scheme

| scheme | 의미 | grain | 좌표 | 직접 비교 가능한 범위 |
|---|---|---|---|---|
| `eat:auction-location-sido` | eaT 공고 소재 시도 | 관측된 `SIDO_CD` | 없음 | 같은 scheme/버전 |
| `eat:auction-location-sigungu` | eaT 공고 소재 시군구 | 관측된 `SIGUNGU_CD` | 없음 | 같은 scheme/버전 |
| `eat:eligibility-area` | eaT 참가제한 `PDLC_CD` (라벨 `PDLC_NM`은 `eat-v3`부터 `code_label_observation`으로) | 관측된 `PDLC_CD` | 없음 | 같은 scheme/버전 |
| `mois:administrative-region` | 행정안전부 **법정동코드** | 시도·시군구 두 단계만 승격 | `core.code_value_coordinate` | 같은 scheme/release |
| `neis:school` | NEIS 학교 식별자 | 학교 | 없음 | 같은 scheme/버전 |
| `svg-maps:south-korea-sido` | 시도 지도 도형 id(`@svg-maps/south-korea` 2.0.0, CC BY 4.0) | 도형 17 | 없음(도형은 web 정적 자산) | 같은 scheme/버전 |

`SIDO_CD`/`SIGUNGU_CD`와 `PDLC_CD`가 같은 지역처럼 보여도 직접 조인하지 않는다. 소유기관과
의미가 다른 코드 체계이므로 근거가 있는 `CodeMapping`을 통해서만 eligibility에 사용한다.

`mois:administrative-region`의 canonical 파일·grain·계층·좌표·매핑 정책은
[ADR 0035](../adr/0035-administrative-region-canonical-and-mapping.md)가 소유한다. 요약하면
code는 원본 10자리 문자열 그대로, 계층은 `core.code_release_member.parent_code_value_id`가
release별 사실로, 좌표는 `core.code_value_coordinate`가 CRS·근거 observation과 함께,
eaT 대응은 `core.code_mapping`의 `label_verified`(자동, 양쪽 유일 라벨 일치) 또는
`reviewed`(사람) 행으로만 성립한다. 매핑 없음은 행의 부재이며 그 수는
[`reference-data-coverage.md`](../operations/reference-data-coverage.md)가 센다.

시도 지도 도형(ADR 0121 결정 3)은 지역의 정체가 아니라 "web 자산의 어느 path를 칠하는가"다. eaT 참가제한지역의
시도 전체 코드(`01000`~`18000`) → 도형 대응은 `packages/db/src/seeds/sido-shapes.ts`의 검토된 선언이
배포마다 `core.code_mapping`에 `reviewed` 행으로 멱등하게 심는다. 근거는 eaT가 그 코드에 `{시도 축약}/전체` 라벨을
붙인 첫 관측이며, 그 관측이 없는 코드는 행이 없다(지도에서 빠지고 목록에는 남는다). 시작 경계는 열일곱 시도 경계가
성립한 2012-07-01(세종 출범)이다. eaT는 광주·전남을 `05000`·`13000`과 `18000 전남광주`로 함께 쓰므로(2026-12-14
실측: `18000`은 2015년 공고부터 지금까지, `05000`·`13000`은 2026-07-13~08-03 공고에만) 서로를 유효기간으로 끊지
않고, `18000`은 두 도형에 `overlaps` 두 줄로 잇는다. 시군구 코드는 도형에 잇지 않는다.
오늘 수집 지도는 공고지역 시도로 칠하므로 eaT 공고지역 시도 코드(`1`~`18`, `SC066`) → 도형 대응을 같은 파일에 따로 선언한다
(#1107). 근거는 그 코드에 시도 이름(`경남`)을 붙인 첫 관측이고, 광주·전남·`18 전남광주`는 참가제한지역과 같은 꼴로 잇는다. `0 기타`는 잇지 않는다.
두 체계는 같은 시도라도 서로의 매핑을 빌려 쓰지 않는다(AGENTS 6).

### 4.3 정부 코드가 없는 분류

품목처럼 공식 코드가 없는 개념에는 가짜 정부 코드를 만들지 않는다.

- `Taxonomy`: eatbid가 소유하는 분류 체계와 버전
- `TaxonomyTerm`: 내부 분류 항목
- `ClassificationRule`: 규칙/모델 버전과 유효기간
- `AuctionClassification`: 대상, term, 출처 필드, rule version, confidence/검토 상태

공고명에서 추정했다면 그 사실을 숨기지 않고 `source = inferred_from_title`로 남긴다.

## 5. 원본 관측과 revision

R2 객체 키:

```text
raw/{source}/{endpoint}/{sha256}.xml.gz
```

동일 바이트는 같은 객체를 공유할 수 있지만 HTTP 요청 관측은 매번 별도 행이다.
`ingest.raw_observation`은 최소한 다음을 가진다.

- `observation_id`, `run_id`, source, endpoint
- 정규화한 request parameters, 요청/응답 시각, HTTP status
- content hash, object key, byte length, compression

처리 순서는 `HTTP response → hash → R2 write 확인 → observation commit → parse`다.
`raw_observation`은 불변 HTTP 증거이며 source entity ID, parser 상태, schema fingerprint,
quarantine reason을 소유하지 않는다. parser 해석은 processing run별
`normalization_attempt(run_id, observation_id, parser_version)`에 append한다. 성공 attempt의
exact output은 `normalization_attempt_record`로 연결하고, 격리는 bounded reason을 남긴다.
파싱 실패도 raw를 잃거나 과거 attempt를 덮어쓰지 않는다.

정규화 성공만으로 schema shape를 승인하지 않는다. `(source, endpoint, parser_version)`별 reviewed
dataset/column contract가 parser와 같은 canonical fingerprint algorithm을 사용하며, attempt의
fingerprint가 다르거나 contract가 없으면 `SOURCE_CONTRACT`로 publication을 막는다. 새 column은
raw/attempt에 그대로 관측한 뒤 별도 human review로 contract를 갱신한다.

capture/backfill은 자기 run의 observation만 처리한다. replay는 새 HTTP observation을 만들거나
원래 `run_id`를 바꾸지 않고 `replay_input` manifest로 기존 evidence를 참조한다. 같은 parser의
deterministic normalized record는 여러 attempt가 재사용할 수 있고, 새 parser는 독립 key와
attempt를 만든다.

Replay identity는 호출자가 제공한 run/publication UUID, build/parser version, start time과 exact raw
observation ID set이다. `ReplayRunRepository`가 runtime shape와 unknown observation을 먼저 검증하고,
run + pending publication + 정렬한 manifest 전체를 repository-owned transaction 하나로 동결한다.
capture용 repository는 replay run을 만들 수 없고 publication repository도 manifest member를 추가하지
않는다. 같은 run ID 재호출은 이 metadata와 member set이 모두 같아야 하며 일부 input을 나중에
붙이거나 다른 publication ID로 바꾸지 못한다.
capture repository의 request 계획, raw/blob 기록, 실패 전이는 run을 잠그고 capture/backfill mode만
허용하므로 replay run의 evidence ledger나 pending publication을 우회 변경할 수 없다.

`ingest.run`의 `run_id`는 한 번의 capture/replay 실행 정체성이고, `ingest.source_release`의
`source_release_id`는 downstream이 재사용하는 봉인된 raw 입력 집합 정체성이다. 둘은 서로
대체하지 않는다. source release는 다음 네 table을 소유한다.

- `source_release`: source, release name, as-of, 상태와 manifest SHA-256을 가진 release header
- `source_release_run`: release에 포함한 실행 membership
- `source_release_observation`: release에 포함한 immutable raw observation membership
- `source_release_dataset`: endpoint/dataset/record type/parser/schema fingerprint, required 여부와
  dataset record completeness count

dataset count는 같은 source record grain에서 `normalized + quarantined <= observed <= expected`다.
release는 항상 `planned`로만 INSERT하고 terminal 상태는 `planned → sealed` 또는
`planned → failed` 전이로만 만든다. seal에는 적어도 하나의 `required` dataset 행이 필요하며, 각
required dataset은 `observed = expected` 및 `normalized + quarantined = observed`를 만족해야 한다.
명시된 required 행의 모든 count가 0인 것은 exact complete지만 required 행 자체가 없는 manifest는
봉인할 수 없다. sealed/failed header와 세 membership table은 DB trigger로 INSERT·UPDATE·DELETE가
모두 금지된다. membership trigger는 OLD/NEW parent를 ID 오름차순으로 잠가 seal UPDATE와 직렬화하므로
동시 변경이 sealed manifest로 섞이지 않는다. 같은 source와 non-null manifest SHA-256은 하나의
release만 식별한다. 누락 원본, parser 정정, backfill 또는 membership 추가는 과거 release를 고치지
않고 새 release를 만들어 표현한다.

source release의 terminal transition은 repository-owned `READ COMMITTED` transaction에서만 허용한다.
DB trigger도 transaction isolation을 검사해 REPEATABLE READ/SERIALIZABLE terminal 전이를 SQLSTATE
`25000`으로 거부한다. parent lock은 child mutation과 seal을 직렬화하지만 REPEATABLE READ의 과거
dataset snapshot을 새로 만들지 않으므로, 이 fail-closed rule 없이는 stale complete snapshot이
incomplete release를 seal할 수 있다. Task 2 repository는 이 transaction isolation을 public contract로
유지하며 terminal write를 다른 isolation에서 재시도하거나 우회하지 않는다.

새 normalized interpretation이 생길 때만 새 `AuctionRevision`을 만든다. revision은
`normalized_record_id`를 통해 observation과 parser version을 직접 추적한다. 같은 raw라도 새 parser가
새 normalized record를 만들면 별도 revision이고, replay가 같은 normalized record를 재사용하면 기존
revision을 재사용한다. 현행 뷰가 검증된 최신 revision을 선택해도 과거 이력은 삭제하지 않는다.

## 6. 발행과 멱등성

- 수집 실행은 요청 단위 계획과 기대 `TOT_CNT`를 먼저 기록한다.
- 관측 중복 방지 키와 source entity/revision content hash unique constraint를 DB로 강제한다.
- 모든 요청 단위와 current run/parser의 final normalization attempt를 검증한 뒤에만
  publication을 `validated`로 만든다.
- 검증된 exact normalized record ID는 `publication_record`에 동결하며 projector는 이
  manifest만 소비한다.
- projector fingerprint는 member별 `(source_system, external_bid_id, raw_content_sha256,
  parser_version, normalized_payload_sha256)` tuple만 정렬해 계산하며 bigint ID/행 순서는 포함하지 않는다.
  제외가 있는 발행만 원장의 관측 ID를 함께 봉인한다(아래 ADR 0061 항).
- replay resume, validation, projector는 `run → raw/topology → publication → publication_record` 순서로
  잠근다. projector는 canonical row와 revision-scoped bigint 관계를 insert-or-verify한 뒤 exact member
  count가 성공한 경우에만 한 transaction으로 `published`를 전환한다.
- projector는 capture의 `raw_observation.run_id` 또는 replay의 exact `replay_input` candidate set과
  candidate별 current-parser attempt/member bijection을 다시 잠가 검증한다. factory output은 잠근
  lineage/source/hash와 재비교하고 relation은 purchaser 및 `(code_value_id, role)` 전체 set이 정확해야 한다.
- candidate→attempt→record 잠금/검증은 source-agnostic PostgreSQL topology verifier가 단독 소유하며,
  Task 8 validation과 Task 9 projection은 같은 결과를 소비한다.
- 같은 verifier의 partial invariant는 incomplete running/source/data-failed replay에서 missing candidate를
  허용하되, 존재하는 current-parser final attempt와 normalized/quarantined별 정확한 1/0 member lineage만
  허용한다. strict coherent는 모든 candidate가 normalized인 이 invariant의 refinement다.
- terminal 재검증은 current attempt-record member를 다시 잠그고 계산하여 frozen sorted member
  set과 status/metadata/count를 정확히 비교한다. validated 상태는 failed request, request/candidate
  count drift, missing/mismatched/non-normalized attempt, output parser/type/observation drift, 미검토
  schema contract가 하나라도 있으면 거부한다. Task 8 auction은 candidate별 정확히 한 output을
  요구하므로 swapped edge나 2-output/0-output 재분배도 거부한다. join table의 미래 N:M 표현력은
  유지하지만 이 publication 계약에서는 cardinality나 global member set만 같아서는 통과하지 않는다.
  failed 상태는 외부 수정으로 승격하지 않는다. source/data failure는 빈 manifest를,
  projection failure는 coherent topology의 exact frozen manifest를 typed failure 반환보다 먼저 검증한다.
  source/data completeness failure는 incomplete일 수 있지만 partial structural coherence는 필수다.
- 발행의 수량 등식은 `expected = published + excluded`다(ADR 0061). 제외할 수 있는 것은 레코드 범위의
  위반뿐이고 단위는 정규화 레코드 한 건 전체(revision·품목·명단·낙찰·회차 연결)이며, 제외마다
  `ingest.publication_exclusion`에 발행·관측·단계(`normalize`|`project`)·사유를 한 행으로 적는다. 창 전체
  결함(기대 수 불일치, 코드 체계 누락, `source_entity` 중복, parser version 불일치, 모르는 record type,
  chronology·fingerprint 불일치)이거나 제외가 발행당 `min(50, max(1, floor(1% × N)))`를 넘으면 발행 전체가
  실패한다. 원장에 없는 결손은 허용하지 않는다. 정규화 단계 제외는 validate가 검증과 같은 transaction에서
  적는다(EAT-294). 레코드 범위는 격리 사유 문장의 열거표(`pipeline/exclusion_scope.py`)로 가르며 열거 밖의
  사유는 창 전체 결함이다. 해석에 성공한 레코드의 미검토 schema는 창 전체 결함이고, 격리된 관측의 지문은 그
  한 건의 기록이라 세지 않는다. 투영 단계 제외는 아직 없으므로(EAT-295) 원장의 `project` 행은 투영을 멈춘다.
  제외가 0이면 모든 등식이 이전의 `expected = normalized = published`와 같다.
- 제외가 있는 발행의 fingerprint는 구성원 fingerprint와 원장 `(observation_id, stage, reason_code)` 정렬
  목록을 함께 봉인한 값이다. 제외가 0이면 구성원 fingerprint 그대로라 이미 발행된 publication의 재검증 값은
  바뀌지 않는다.
- **반영의 거래 단위는 공고 회차 묶음이다(ADR 0084 결정 1, #364).** 발행은 봉인·검증 단위로 남고, core 반영은
  `validated → projecting → published`로 간다. 먼저 쓰지 않고 전 구성원을 투영·검증해 지문을 낸다(계약 위반은 여기서
  아무것도 쓰지 않고 실패한다). 그다음 체크포인트(`ingest.publication.projected_member_count`)부터 구성원
  `PUBLICATION_PROJECTION_BATCH_SIZE`개(기본 20)씩 짧은 거래로 쓰며 같은 거래에서 체크포인트를 옮긴다. 구성원 하나가 공고
  회차 하나라(validate가 같은 공고 중복을 막는다) 한 회차의 개정본·기관·명단·낙찰은 한 거래에 함께 들어간다. 마지막
  짧은 거래가 id·제외 원장·관계 집합(모든 구성원의 revision)을 다시 보고 `published`로 올린다. 반영 중인 창은 일부
  회차만 새 값으로 보이며 각 회차는 완결이다. 반영 중 run은 `validated`에 머문다. 묶음 크기 0은 옛 동작(발행 하나 =
  거래 하나)이다. mart build는 채울 때 `projecting` 발행 수를 `projecting_publication_count`에 남긴다.
- 실패/불완전 실행은 원인과 raw를 보존하지만 현재 canonical snapshot을 바꾸지 않는다. 묶음 반영 도중 쓰기 충돌로
  실패한 발행은 이미 커밋한 회차를 core에 남기고(체크포인트가 그 범위를 말한다) `failed`가 된다.
- deterministic projection 충돌은 core write를 rollback하고 `PROJECTION_CONTRACT`로 실패시키되 이전
  `validated_at`과 frozen member를 보존한다. 실패 표시는 fresh connection transaction으로 내구화하고,
  projector는 ambient transaction이 아닌 idle connection의 repository-owned transaction만 허용한다.
  transient DB/provider 오류는 validated 상태로 남겨 retry한다.
- mart는 영향받은 partition/cohort를 새 build ID로 만든 뒤 원자적으로 활성화한다.
- 재처리는 `replay_input`의 raw observation 집합과 processing parser/projector version을
  명시한다. orchestration은 manifest-only/일부 normalized/running/validated/projecting/published checkpoint에서
  단조롭게 재개한다. failed state는 저장된 typed category를 R2 접근보다 먼저 반환하고,
  published state도 저장 count만 신뢰하지 않고 exact topology/relation/fingerprint를 재검증한다.

## 7. 분석 모델

분석은 `core`의 사실을 소비하되 별도 `mart` 테이블에 저장한다.

일반 빌드 흐름의 mart는 아래 셋과 참가제한지역 회차 mart, 업체 회차 mart이고, 앞의 셋은 각각 결정 화면의 한 자리를 읽는다.

| 표 | grain | 읽는 화면 |
|---|---|---|
| `mart.org_round_summary` | `(build_id, auction_attempt_id)` | 결정(흐름·과거 회차·레일), 오늘(기관 요약) |
| `mart.win_rate_distribution_monthly` | 대리키 + `(scope, region, org, floor_rate, award_method, month, bin)` | 결정(호가창), 비교집단 |
| `mart.open_auction_snapshot` | `(build_id, auction_attempt_id, observed_at)` | 오늘(열린 공고), 결정(참여 수 추이) |

**참가제한지역 회차 mart([ADR 0106](../adr/0106-map-aggregates-and-tile-layout.md) 결정 1·2, #911).** 심화 분석의 지역 숫자(공고 수·학교 수·보통 참여·
낙찰 값 가운데·하한선과 차이·하한미달 비율)는 회차 요약이 아니라 이 mart에서 나온다. 회차 요약 build의 지역 축은 eaT 공고지역이고 build는
체계 하나를 적으므로, 참가제한지역 줄은 자기 mart 이름(`eligibility_round`)과 build를 갖는다 — build의 `region_scheme`은
`eat:eligibility-area`다(AGENTS 6). 한 build가 두 표를 함께 채우고 함께 회수된다. 두 표는 build 원장 말고는 FK가 없다(core FK는 만들 때
백필 투영과 잠금이 부딪친다, EAT-340). 표와 등록은 #911이 두었고 채우는 빌더(`mart/eligibility_round.py`·`eligibility_round_summary.py`)는
#922가 더했다. 과거 기록 예약(`eatbid-history-marts`)이 회차 요약과 같은 회차에 만들고, 예약이 넘기는 공고지역 체계 인자와 상관없이 build의
체계는 참가제한지역으로 고정된다(`FIXED_REGION_SCHEMES`). web 읽기 캐시가 없는 mart라 캐시 무효화 범위에는 싣지 않는다(ADR 0121 결정 6).

| 표 | grain | 담는 것 |
|---|---|---|
| `mart.eligibility_round` | `(build_id, auction_attempt_id, eligibility_area_code_value_id)` — 한 회차가 여러 지역에 열리면 지역마다 한 줄 | 개찰 시각, 기관, 낙찰 방식, 하한율, 품목 원자, 기초금액(통화), 참여 업체 수·투찰 수·하한미달 투찰 수, 결과 갈래(`awarded`·`not-awarded`·`roster-pending`·`unknown`), 낙찰 업체, 낙찰 값(기초금액 대비 투찰률)과 하한선과의 차이(%p), 함께 연 공고·시도 전체 제한 여부, 최신 개정본의 마감 시각(참가 가능 지역 미리보기의 하루별 마감 수, #1014 — 열이 생기기 전 build는 비어 있다) |
| `mart.eligibility_area_period_summary` | `(build_id, eligibility_area_code_value_id, period)` — 기간은 `12m`·`6m` | 기간 경계(KST 날짜), 공고 수·학교 수·낙찰 회차 수, 참여 가운데·낙찰 값 가운데·하한선과 차이 가운데, 투찰 수와 하한미달 투찰 수(비율은 분자·분모로) |

조건(품목·기초금액 범위)이 붙은 숫자는 요약이 아니라 회차 줄에서 `(build_id, eligibility_area_code_value_id, opened_at desc)` 인덱스 범위로
그 자리에서 센다. 물린 build는 회차 요약처럼 3시간 뒤 회수한다.

셈 규칙(#922):

- **기간**은 개찰 시각의 KST 날짜로 build `as_of` 날짜까지(포함) 거슬러 12달·6달이다(달력 달로 자르지 않는다). 줄 표는 12달 줄만 싣는다.
- **공고 하나**는 최신 개정본(관측 번호 순)이고, 지역은 그 개정본의 참가제한지역 코드다. 개찰이 공고보다 45일 넘게 뒤인 회차는 회차 요약의
  격리와 같은 판정으로 뺀다. 참가제한지역을 관측하지 못한 회차는 줄이 없다(제한 없음과 다르다).
- **결과 갈래**: 어느 개정본에든 낙찰 결정이 있으면 `awarded`, 명단 줄이 있고 낙찰이 없으면 `not-awarded`, 명단 계약이 빈 명단을 말하면
  `roster-pending`, 그 밖은 `unknown`이다. 명단이 없는 회차의 참여·투찰 수는 0이 아니라 없음이다.
- **품목**은 품목 원자 연결이 정확히 하나일 때만 싣는다. 둘 이상인 회차와 연결 없는 회차는 없음이다.
- **요약 가운데값**은 낙찰 회차만 세고(표본 수 `awarded_round_count`) 짝수 표본은 두 가운데의 정확한 평균이다(저장 열 자릿수로 반올림).
  하한미달 비율의 분모는 하한미달을 셀 수 있었던 회차(예정가격 관측)의 투찰만 더한다. 그 지역에 그 기간 회차가 없으면 0과 없음의 줄이 있다.
- 옛 광주·전남 코드(`05`·`13` 접두사)는 매핑하지 않고 자기 code value 줄로 남는다(AGENTS 6) — 2026-12 기준 12달 안에 171건이다.

**업체 회차 mart([ADR 0099](../adr/0099-firm-lookup-reads-firm-round-mart.md), #935).** 업체 상세의 모든 칸(요약·달별 막대·값 점·넣은 공고 표·
자주 넣은 학교·가져간 업체)은 업체 하나의 줄 범위에서 그 자리에서 센다. `core.bid_submission`은 개정본마다 명단을 다시 쌓아 공고·업체 한 쌍당
약 8.7행이라, 요청마다 개정본 정리·단위 변환·낙찰 판정을 다시 하지 않도록 이 mart가 한 번 정리한다. 표 하나(`mart.firm_round_entry`)이고
build 원장 말고는 FK가 없다(EAT-340). 빌더는 `mart/firm_round.py`이고, 과거 기록 예약이 아니라 밤 예약 `eatbid-firm-marts`(매일 21:36 KST,
`build-history-marts --set firm`)가 하루 한 번 만든다 — 업체 상세는 마감 전날 밤에 쓰여 그날 낮 개찰까지 담으면 되고, 24달 줄을 하루 네 번
다시 쓰면 같은 mutex를 오래 잡는다. build 뒤에 수집한 공고는 서버가 `core`에서 함께 읽으므로 업체 상세와 `자주 넣는 업체`의 수는 이 예약을 기다리지 않는다
([ADR 0141](../adr/0141-firm-rounds-read-fresh-collections.md)). 물린 build는 3시간 뒤 회수한다. web 읽기 캐시가 없는 mart라 캐시 무효화 범위에 싣지 않는다.

| 표 | grain | 담는 것 |
|---|---|---|
| `mart.firm_round_entry` | `(build_id, supplier_party_id, opened_at, auction_attempt_id)` — 공고 하나에 업체 하나가 한 줄 | 기관, 낙찰 방식, 하한율, 품목 원자(하나일 때만), 명단 업체 수, 이 업체가 낸 투찰 수, 이 업체 값·개찰 뒤 하한선·낙찰 값(셋 다 기초금액 대비 투찰률), 결과 갈래(`awarded`·`above-floor`·`below-floor`·`not-awarded`·`unknown`), 낙찰 업체, 그 줄의 상호 원문 |
| `mart.firm_period_summary` | `(build_id, supplier_party_id)` — 업체 하나가 한 줄 | 기간(지난달까지 12달)의 투찰·낙찰·다음 순위·하한미달 수, 참여 업체 평균(반올림하지 않은 합), 낙찰 금액, 마지막 개찰, 높은 투찰 수와 센 배수, 추천을 받을 수 있는 공고의 투찰 수와 하한율을 모르는 투찰 수(`mart-r17`), 넣은 자리 지역과 주로 넣는 지역, 많이 나온 품목 둘, 최근 상호 원문 |

업체 하나의 기간은 PK 앞 열 `(build_id, supplier_party_id, opened_at)` 범위로, 기관 하나의 기간은 `(build_id, organization_id, opened_at desc)`
인덱스로 읽는다. 업체 쪽 인덱스를 PK와 따로 두지 않는 것은 사본 크기 때문이다(ADR 0099 Consequences).

셈 규칙(#935):

- **기간**은 개찰 시각의 KST 날짜로 build `as_of` 날짜까지(포함) 거슬러 24달이다. 개찰이 공고보다 45일 넘게 뒤인 회차는 뺀다(회차 요약의 격리와 같은 판정).
- **명단**은 그 공고 최신 개정본(관측 번호 순)의 명단이다. 명단 줄이 없는 공고는 업체 줄도 없다.
- **낙찰 업체**는 회차 요약과 같은 규칙이다 — 최신 개정본에 붙은 낙찰 결정. 같은 core로 만든 두 build가 같은 낙찰자를 내는지 통합 시험이 본다.
  참가제한지역 mart는 "어느 개정본에든 낙찰 결정"을 쓰므로 최신 개정본이 결정을 잃은 드문 공고에서 둘이 갈릴 수 있다.
- **대표 투찰**: 한 업체가 한 공고에 여러 번 냈으면 낙찰된 투찰, 그다음 원천 순위, 명단 순번 순으로 하나를 싣고 낸 수를 따로 둔다. 값을 평균하지 않는다.
- **결과 갈래**: 낙찰 결정이 이 업체면 `awarded`, 결정이 없으면 `not-awarded`. 다른 업체가 낙찰이면 이 업체 사정률을 하한율과 견줘
  `below-floor`·`above-floor`이고, 하한율이 없거나 예정가격을 관측하지 못했으면(추첨 전 0) `unknown`이다.
- **값**은 예정가격 ÷ 기초금액이 0.5~2 밖이면 셋 다 없음이다(EAT-365). 사정률 절댓값이 10,000 이상인 투찰은 원천이 다른 값을 적은 것이라
  그 업체 값만 없음이고 줄과 판정은 남는다.
- **상호**는 그 줄 명단의 원문이다. 상호가 바뀐 업체도 숫자 id 하나로 묶이고, 줄마다 그때의 상호를 갖는다(ADR 0063). 이름으로 묶지 않는다(AGENTS 2).
- **12달 합계(`mart.firm_period_summary`, [ADR 0157](../adr/0157-firm-period-summary-and-operator-firm-list.md))**는 위 줄에서 같은 build가 센다. 결과가 `awarded`·`above-floor`·`below-floor`인 공고만 세고, 지역은
  공고의 참가제한지역을 자리 지역(ADR 0152)으로 옮겨 센다. 전국 업체 목록과 업체 한 곳의 12달 합계는 이 줄 하나를 읽는다.

**업체 값 비교 발행([ADR 0162](../adr/0162-firm-value-comparison-publication.md), #1736).** 밤 build가 아니라 저장소 밖에서 셈한 결과를 운영자가 한 번에
넣는다([runbook](../operations/firm-value-comparison.md)). 세는 공고는 업체가 넣은 공고 가운데 추천값을 셈할 수 있었던 것뿐이라, 여기의 실제 낙찰 수는
위 12달 합계의 낙찰 수가 아니고 둘을 섞지 않는다. 화면은 가장 나중에 넣은 발행 하나만 읽고 운영자에게만 보인다.

| 표 | grain | 담는 것 |
|---|---|---|
| `mart.firm_value_comparison_build` | `comparison_build_id` — 발행 하나 | 기간의 첫 달과 끝 달, 모델 버전, 셈한 시각, 넣은 시각, 줄 수 |
| `mart.firm_value_comparison` | `(comparison_build_id, supplier_party_id, opened_month_kst)` — 업체 하나의 개찰 달 하나 | 셈한 공고 수, 그 안의 실제 낙찰 수, 재생 낙찰 수, 기대 낙찰 수. 셈한 공고가 없는 달은 줄이 없다 |

**화면에 처음 보인 시각(#911).** 줄 표지 `N분 전 들어옴`과 오늘 수집 칸은 수집이 처음 본 시각(`ingest.attempt_first_seen`, API 역할은 못 읽음)이
아니라 화면이 그 줄을 처음 읽을 수 있게 된 시각을 읽는다. 새 공고는 처음 실린 build의 활성화 시각이고, 결과는 명단을 처음 실은 발행이 끝난 시각이다
([ADR 0140](../adr/0140-round-summary-reads-fresh-collections.md) 결정 5). 활성 전환이 `activated_at`에 계획의 `computed_at`을 적으므로 빌더가 채우기 거래 안에서 값을 정한다.

- `mart.open_auction_snapshot.first_visible_at`: 앞 활성 스냅샷 build에 있던 공고는 그 값을 잇는다. 거기 없는 공고는 보존 중인 물린 build
  가운데 가장 먼저 활성이 된 것의 값을 잇고(잠시 빠졌다 돌아온 공고), 어디에도 없던 공고만 이 build의 활성화 시각을 받는다. 실패한 build는
  보지 않는다.
- `mart.org_round_summary.result_visible_at`(`mart-r14`): 앞 활성 회차 요약 build에서 이미 명단(`list_count`)이 있던 회차는 그 값을 잇는다. 명단이 없었거나 회차 자체가 없었으면,
  명단을 처음 실은 정기 수집(`poll-results`·`poll-open`·`daily-reconcile`)의 발행이 끝난 시각을 받는다. 재처리와 백필이 실은 명단은 앞 build에 회차가 있었을 때만 이 build의
  활성화 시각을 받는다. 명단이 없으면 null이다. 서버가 build를 기다리지 않고 core에서 읽은 줄도 같은 규칙으로 이 값을 낸다.
- 둘 다 null은 "모름"이다. 앞 활성 build가 없는 첫 build, 열이 생기기 전부터 있던 줄, 앞 build에 없다가 재처리나 백필로 명단을 들고 처음 나타난 지난
  회차가 그렇다 — 지금 시각으로 메우면 이미 있던 줄 수천 건이 방금 들어온 것으로 보인다(AGENTS 3). 활성 build 안에서 최근 줄부터
  읽는 인덱스 `(build_id, *_visible_at desc)`가 각각 있다.

`ingest.run`에는 수집 표지가 갈래마다 마지막으로 끝난 회차를 찾는 인덱스 `ingest_run_mode_status_ended_idx (mode, status, ended_at desc)`와,
수집 감시·수집 표지·운영자 관제가 갈래마다 가장 최근에 시작한 회차를 찾는 인덱스 `ingest_run_mode_started_idx (mode, started_at desc)`가 있다. 이 표의 행은
지우지 않는다.

`mart.open_auction_snapshot`은 목록 관측만으로 만들어지지 않는다. 목록에는 마감·기초금액·참여 수만
있고 하한율·품목·지역·기관 이름·제목·공고번호가 없어서, 빌더가 같은 `auction_attempt`의 **최신
`core.auction_revision`**을 조인해 `floor_rate`·`item_label`·`region_sido_code_value_id`·
`region_sigungu_code_value_id`·`announced_at`·`title`·`display_bid_no`를 함께 싣는다(`mart-r4`, EAT-247·248).
"최신"은 관측 번호 순이다(`mart-r12`, [ADR 0065](../adr/0065-latest-revision-is-latest-observation.md)). 개정본 번호는 투영 순서라
재처리가 옛 관측을 늦게 앉히면 더 큰 번호를 얻어(2026-09 회차 11,162건 중 10,849건) 번호 최대값은 최신이 아니다. 그 값을
어느 해석에서 읽었는지는 `terms_revision_id`가 가리키고, 상세를 아직 따지 않은 공고는 이 열들과 계보가 모두
null이다. `title`은 검색 술어가 읽는 열이고 `display_bid_no`는 표시·복사용 문자열이지 조인 키가 아니다
(AGENTS 2).

품목은 스냅샷 열이 아니라 다리표 `mart.open_auction_snapshot_item(open_auction_snapshot_id, item_code_value_id)`다
(`mart-r5`, EAT-230). 원천 라벨 한 문자열(`육류 , 가금류`)이 `eatbid:auction-item` 원자 여러 행으로 투영되며, 빌더가
`item_label`을 `read_item_label` 규칙(core 투영과 같은 함수)으로 읽어 채운다 — 어휘 밖 낱말은 행을 만들지 않고
원본 라벨은 `item_label`에 남는다. 오늘 화면의 품목 축·품목 배지·저장 조합 건수는 전부 이 표를 코드로 조인해
세며 라벨 문자열을 더듬지 않는다. 저장 조합의 품목(`app.workspace_filter_combination_item`)도 같은 체계의
`item_code_value_id`를 가리킨다. 어휘 밖 조각은 다리 행을 만들지 않는 대신 `mart.build_vocabulary_gap(build_id,
scheme_namespace, fragment, row_count)`에 build마다 남기고, 운영 기대 `item-vocabulary-gap`이 활성 build에 행이 있으면
조각마다 알린다 — 없던 결손이 관측 결손(`품목 미상`)으로 보이지 않게 하기 위해서다(AGENTS 3, EAT-255). `organization_label`은 이
공고의 revision이 아니라 조직 코드에 매달린 `core.code_label_observation`의 최신 관측이므로 계보에
포함되지 않는다 — 이름은 표시값이고 조직 정체성은 여전히 code value가 갖는다.

회차 요약의 품목도 같은 모양이다. `mart.org_round_summary`의 단일 열 `item_code_value_id`는 합성 라벨 회차를 담지 못해 운영에서
늘 null이었고, 그 위의 결정 화면 품목 필터는 아무 행도 맞추지 못했다. `mart-r7`(EAT-256)부터 품목은 다리표
`mart.org_round_summary_item(build_id, auction_attempt_id, item_code_value_id)`이며 빌더가 스냅샷과 같은 함수
(`mart/item_bridge.py`)로 채우고 어휘 밖 조각은 같은 `build_vocabulary_gap`에 센다. 기관 회차 API의 `item` 질의는
원자 enum이고 응답 행은 `items`(원자 배열, null은 라벨 미관측·빈 배열은 어휘 밖)를 싣는다. 결정 화면의 품목 메뉴·선택
강조·흐름 차트의 "같은 조건" 판정은 이 집합으로 한다. 낙찰률 분포의 `item_code_value_id` 자리는 어떤 규칙도 채우지
않던 죽은 코호트 축이라 같은 판에서 지웠다 — 품목 코호트가 필요해지면 새 calc_version에서 명시 축으로 다시 세운다
(PDR-0004: 품목은 코호트를 좁히지 않는다).

**읽어 낸 품목은 다리표와 다른 표에 있다([ADR 0138](../adr/0138-item-reading-from-word-table.md)).** eaT 품목 칸이 빈 공고(약 1/3)와 품목 칸에 옛 낱말(`축산물`)이
남은 공고는 빌더가 품목 칸의 옛 낱말, 제목 순서로 낱말 표(`core/item_words.py`)를 적용해 읽는다. 제목은 이미 core에 있어 원문을 다시 파싱하지 않는다. 결과는 `mart.open_auction_snapshot_item_reading`과
`mart.org_round_summary_item_reading`에 품목마다 한 줄로 두고, 줄은 출처(`source`), 확실성(`certainty`: `named`는 글이 그 품목을 말함, `possible`은 묶음 이름이라
섞일 수 있음), 읽은 낱말(`word`)을 갖는다. 읽은 표의 버전은 `mart.build_item_words(build_id, words_version)`에 build마다 한 줄로 둔다. 줄이 없는 build는 공고 글을 읽지
않은 build이고, 그래서 "글이 품목을 말하지 않았다"와 "아직 읽지 않았다"가 나뉜다. 다리표는 eaT의 관측이고 이 표는 우리의 해석이라 섞지 않는다. 자리 배정과 K2는 이 표를
읽지 않는다. 표에 없는 낱말은 `build_vocabulary_gap`에 체계 이름 `eatbid:item-words`로 세며 `item-vocabulary-gap` 경보와 무관하다. API는
요청이 `include=item-reading`을 보낼 때만 이 표들을 쓴다.

**학습 맞춤 mart 둘([ADR 0076](../adr/0076-learned-pick-as-recommended-amount-engine.md)).** 연구 실험실의 학습 모형 K2를 옮긴 것이고 core 사실과 계산 대상 view에서
만든다. 값 build마다 대상 업체의 결과를 부속 표 하나에 남긴다.

| 표 | grain | 만드는 곳 | 읽는 자리 |
|---|---|---|---|
| `mart.learned_pick_model` | `(build_id)` — 개찰 달 하나의 앞 달까지로 학습한 모형 한 벌. 활성인 동안 올라온 공고는 개찰 달과 상관없이 이 모형으로 계산한다 | 매달 3일 `learned-pick-train` | 값 계산, 응답 근거(판·학습 창·검증 달 비율) |
| `mart.learned_pick_value` | `(build_id, supplier_party_id, auction_attempt_id)` — 고른 배수와 값 20개의 목록 `ticket_multiples` | 매일 17:10·21:10 KST `learned-pick-values` | 넣을 공고의 하한 90% 줄. 목록은 서버가 번호를 줄 때 읽는다([ADR 0148](../adr/0148-one-k2-value-list-per-notice-one-ticket-per-business-number.md)) |
| `mart.learned_pick_value_firm` | `(build_id, supplier_party_id)` — 대상 업체마다 `computed`/`below-memory-minimum` | 값 build와 같은 채움 transaction | 운영 화면 사업장 줄의 값 종류(`학습 값`/`계산식 값 · 투찰 기록 적음`), 값 build 멱등 판단 |

값 표는 이용권 계정에 등록된 업체와, 그 계정이 든 자리의 지역에 열린 마감 전 하한 90% 공고의 짝만 담는다([ADR 0156](../adr/0156-values-only-in-account-seat-region-and-one-ticket-set-per-notice.md) 결정 14). 계산하는 공고 수가 고객
수와 함께 늘지 않게 한다. 자리를 새로 받거나 지역이 늘면 다음 5분 회차가 그 지역의 공고를 채운다. 한 업체에 줄이 없는 공고는 자리 밖일 수 있으므로, 줄 수를 업체끼리 견주지 않는다. 줄마다 계산에 쓴 `auction_revision_id`를 남기고, 서버는
그 개정본과 지금 최신 개정본(관측 번호 순, ADR 0065)의 K2 입력 열이 모두 같을 때만 쓴다 — 개정본 번호는 상세를 다시 받을
때마다 바뀌므로 비교하지 않는다. 금액은 저장하지 않는다 — 서버가 배수와 그때의 기초금액·하한율로 만든다.

`ticket_multiples`는 0.0001 단위 정수 20개다. 첫 칸은 `multiple_ten_thousandths`와 같고 뒤 칸은 앞 값들이 이미 있을 때 기대 낙찰을 가장 많이 늘리는
순서이므로, 순서가 뜻이다. 이 열이 생기기 전의 build는 null이다. 값 build는 대상 줄을 모두 쓰지만 모두 계산하지는 않는다. 활성 build가 같은 규칙으로
만든 것이면 관측 입력이 같은 공고의 줄을 최신 개정본 번호로 바꿔 옮겨 적고, 새 공고·입력이 바뀐 공고·새 업체만 활성 모형으로 계산한다(ADR 0148 결정 2). 그래서 지난
회차의 결과가 늦게 고쳐지거나 모형이 바뀌어도 이미 만든 값은 바뀌지 않는다. 활성 build 하나에 두 모형의 줄이 함께 있을 수 있고, 줄마다 `model_build_id`가 값을 고른 모형을 가리킨다.
업체 결과가 `below-memory-minimum`이어도 기록이 넉넉하던 때 만든 줄은 남아 있을 수 있다. `computed_in_build_id`는 줄을 실제로 계산한 값 build다. 계산한 때와 입력 발행, 코드 버전은 그 build의 원장 행에서 찾는다.

**업체 성적 mart 둘([ADR 0090](../adr/0090-value-models-behind-one-port.md) 결정 6, [ADR 0123](../adr/0123-value-model-firm-month-score-in-dataplane-replay.md)).**
성적 대상 업체(운영자 확인 대상 + 값 받는 등록 업체)마다 지난 12달을 B0·K2·V6로 재생한 성적이다. 키는 업체 번호다.
build 하나가 대상 업체 전부의 성적을 담는다 — 한 업체를 계산할 때 앞 활성 build의 다른 업체 줄을 계보 열(`computed_in_build_id`·
발행·`calc_version`·`computed_at`)째 옮기고 그 업체 줄만 새로 넣어 원자적으로 활성화한다. 대상에서 빠진 업체의 줄은 옮기지 않는다.
달이 넘어가면(활성 줄의 끝 달이 지난 달보다 앞서면) 업체마다 다시 계산한다.

| 표 | grain | 만드는 곳 | 읽는 자리 |
|---|---|---|---|
| `mart.value_model_score` | `(build_id, supplier_party_id, award_month_kst, model_id, source)` — 모델은 `b0`·`k2`·`v6`, 출처는 `replay` | 5분마다 `value-check-replay` | 운영 성적 화면의 확인 대상 줄, 이번 달 선정(#1003) |
| `mart.value_model_score_target` | `(build_id, supplier_party_id)` — 재생 달 범위, 읽기·계산에 걸린 초 | 성적 build 개시(걸린 초 0)와 채움 | 업체 계산 상태, 걸린 시간, 달 넘김 판정 |
| `mart.value_model_score_round` | `(build_id, supplier_party_id, auction_attempt_id, model_id)` — 배수·재생 낙찰·표본 안 여부·재생 개정본, K2 줄의 값 목록 `ticket_multiples` | 성적 build 채움(달 성적과 같은 트랜잭션, 앞 build 줄 옮김) | 장부 `include=replay`의 다시 계산한 값(PDR-0034, ADR 0128). 목록은 서버가 한 계정의 사업장들이 번호 없이 함께 넣은 지난 공고의 값을 나눌 때 읽는다([ADR 0148](../adr/0148-one-k2-value-list-per-notice-one-ticket-per-business-number.md) 결정 9) |

`value_model_score_round.ticket_multiples`는 `learned_pick_value.ticket_multiples`와 같은 규칙과 꼴이다. 재생 달보다 앞선 달의 기록과 그 기록으로 학습한 모형만으로 만들므로 그 공고나 그달의 투찰과 결과가 들어가지 않는다. B0·V6 줄과
목록을 만들기 전 규칙(`calc_version`이 `vcr4` 이하)으로 계산한 K2 줄, 앞 버전으로 롤백한 동안 옮긴 K2 줄은 null이다. 활성 성적에 목록 없는 K2 줄이 있는 업체는 재생 작업이 다시 계산한다.

줄마다 그 달 업체가 실제로 낸 하한 90% 공고 수, 모델 값의 기대 낙찰·재생 낙찰·금액, 같은 공고에서 업체 실제 값의 같은 숫자, 두 값의
낙찰 차이와 금액 차이의 95% 운 구간을 담는다. 모델 값을 못 낸 달은 이유(`below-memory-minimum`: 직전 석 달 70건 미만,
`no-model`: 그 달 K2 모형 없음)와 실제 값 숫자만 남긴다. K2 모형은 개찰 달마다 `mart.learned_pick_model`에서 읽는다 — 지금 달은
활성 모형, 지난 달은 운영자가 보관한 연구 달별 모형(`verified`, 활성화하지 않음)이다. 성적 build는 회수하지 않는다(드물게 생기고
"그때 무엇을 보였나"이기 때문이다).

- **모형 build는 회수하지 않는다.** 다시 학습해도 같은 바이트가 나오지 않아, 지우면 화면 장부의 판(모형 sha256)이 가리킬 모형이
  사라진다. 값 build는 다른 mart처럼 회수한다 — 보인 값은 장부가 남긴다.
- **두 표는 Grafana 역할이 읽지 못한다.** mart 전체 SELECT 뒤에서 두 표만 거둔다. 고객 업체의 공고별 값이기 때문이다.
- 학습 재료 창고(약 4.3GB)는 학습 파드 안에서만 만들고 버리며 어느 스키마에도 두지 않는다.

**값 모델 입구와 그림자 기록([ADR 0090](../adr/0090-value-models-behind-one-port.md), Proposed — #466·#467에서 만든다).** 위 두 학습 표는
모델 여럿을 담는 모양으로 바뀐다. 공고별 값은 모델 열을 단 값 표(build마다 전량, 회수함)로 옮기고, 켜진 업체의 앞으로 오는 공고에
낸 모든 모델 값은 build에 묶이지 않는 누적 그림자 기록 표에 남긴다. 이 누적 표는 ADR 0034의 "mart 행은 build에 속한다"의 예외이고
회수하지 않는다 — 그 시각에 무엇을 냈는지는 다시 계산으로 되살릴 수 없어서다(모형 build를 회수하지 않는 것과 같은 이유). 줄마다
입력 발행과 모형 build를 들어 계보는 남는다. 같은 값이 다음 회차에 다시 나오면 줄을 늘리지 않고 마지막 build·시각만 고친다.
업체 × 모델 버전 × 달 성적은 달마다 다시 만드는 파생 mart이고 출처(재생 / 앞으로 기록)를 열로 나눈다. 대상은 이용권 계정 업체와
운영자가 넣은 확인 대상 업체뿐이며 전국 업체 성적을 운영 mart에 두지 않는다(아래 업체 성적표와 같은 규칙). 어느 업체가 어느 모델을
받는지(지정)와 확인 대상은 운영자가 쓰는 `app` 상태다.

업체 성적표 mart(`supplier_monthly_record`)는 `app`의 workspace 모델이 확정된 뒤로 미뤘다. 대상
집합이 "워크스페이스가 등록한 사업자"인데 그 표가 아직 없고, 전체 업체를 빌드하는 것은 명단이
공개라도 우리가 만든 프로파일이라 제품 규칙이 금지한다.

**의미 격리(EAT-199).** 문법과 제약은 통과했지만 업무적으로 불가능한 값 세 종류를 2026-09-12·17 전수에서 봤고 원인은
이렇다. (1) 개찰이 공고보다 3년 뒤인 회차 5건은 원천 payload가 그 날짜를 그대로 준 것이라 파싱이 만든 값이 아니다 —
낙찰이 있는 회차의 최대 간격이 24.3일이므로 `mart.org_round_summary`는 45일을 넘는 회차에 `quarantine_reason =
'opening-gap-over-45-days'`를 달고 행은 남기며, 화면 조회(기관 회차 이력·오늘 화면 기관 요약)는 그 행을 세지 않는다.
열린 공고 스냅샷은 마감이 관측보다 45일 넘게 먼 목록 행을 싣지 않는다 — `closes_at > now()`에 영원히 남는 유령을
막는다. (2) 예정가격 `0`은 eaT가 추첨 전·유찰 회차에 보내는 값이며(0인 회차 14,506건 전부 낙찰·명단 없음) 금액이
아니라 "추첨된 적 없음"이다. core `planned_amount`는 null이고 관측 0은 raw와 정규화 기록에 남는다.
표의 check가 0을 거부한다. (3) 하한율 0.001인 회차(19건)는 낙찰 방식 코드가 모두 `003`이라 코드로는 다른 방식을
가려낼 수 없고, 기초금액=예정가격(추첨 없음)이 특징이며 낙찰 사정률이 55~95로 흩어진다. 하한율이 코호트 키라
90·88 코호트와 이미 섞이지 않으므로 별도 제외 규칙을 두지 않는다 — 정체는 확인하지 못했고 그대로 적어 둔다.

**계보는 행이 아니라 `mart.build` 한 행이 갖는다.** 모든 mart 행의 첫 열은 `build_id`이고
`source_release_id`·`publication_id`·`calc_version`·`builder_version`·`region_scheme`·`as_of`·
`computed_at`·`row_count`는 build가 한 벌만 갖는다. 같은 사실을 수백만 행에 복제하면 권위가 둘이
되고 한쪽만 바뀌는 순간을 DB가 막지 못한다. 활성 build는 mart마다 최대 하나이며 그것이 partial
unique index로 강제된다. 표본 수(`sample_n`)는 조회 시점의 코호트에 따라 달라지므로 행이 아니라
응답이 싣는다. 자세한 것은 [ADR 0034](../adr/0034-mart-build-identity-and-atomic-activation.md)다.

**언제 다시 만드는가(ADR 0060, EAT-300).** 열린 공고 스냅샷은 poll-open·daily-reconcile 발행마다 새 build가 된다. 새로 지어도 같은 내용이면
활성 build를 최대 25분 동안 그대로 쓴다([ADR 0133](../adr/0133-collect-all-day-every-day.md) 결정 2).
과거 기록 mart(`org_round_summary`+`org_round_summary_item`, `win_rate_distribution_monthly`)는 발행마다 만들지 않고
예약 `eatbid-history-marts`가 매일 07:40·12:40·16:40·20:40 KST에 가장 늦게 발행된 publication을 입력으로 만든다.
그 build의 `publication_id`는 "여기까지 반영했다"는 계보이고 계산 범위는 여전히 core 전량이다.
두 예약 사이에 발행한 결과는 오늘 결과를 세는 조회(홈, 전국 현황판, 결과 장부, 개찰 하루, 학교 회차 등)가 `core`에서 함께 읽는다. 통계는 build만
읽는다([ADR 0140](../adr/0140-round-summary-reads-fresh-collections.md), [ADR 0141](../adr/0141-firm-rounds-read-fresh-collections.md)). build 원장은
workflow가 찍은 `started_at`·`computed_at`·`activated_at`과 별도로 채우기 트랜잭션의 실제 시작·끝
`fill_started_at`·`fill_finished_at`(DB `clock_timestamp()`)을 갖는다. 끝이 null인 building build는 채우다 끊긴
것이고, 이 열이 생기기 전의 build는 둘 다 null이다.

build마다 발행 제외 원장에서 파생한 부속 표 둘이 함께 실린다(`mart-r11`, EAT-295, [ADR 0061](../adr/0061-record-scoped-exclusion.md)
결정 5·6). 제외 원장과 관측 수신 시각은 ingest에 있고 서버 역할은 그 표를 읽지 못하므로, 화면이 제외를 말할 재료는 빌더가
옮겨 싣는 수밖에 없다. 두 표 모두 이 build의 release가 아니라 원장 전체를 읽는다 — 제외는 발행마다 쌓이고 재파싱이
해소하는 누적 상태라 촉발한 release만 보면 다른 창의 미해소 제외가 사라진다.

| 표 | grain | 파생 근거 | 읽는 자리 |
|---|---|---|---|
| `mart.build_exclusion_month` | `(build_id, month_kst)` | published 발행의 원장 행 → 관측의 run이 속한 release의 목록 창(`P_BID_BGNG_DT`) 시작 달, 공고(`ELCTRN_BID_ID`) 단위로 센 `excluded_auction_count`와 그중 revision을 못 얻은 `unresolved_auction_count` | 분석 응답 `meta.periodCoverage[].exclusions` |
| `mart.build_stale_auction` | `(build_id, auction_attempt_id)` | 해소 안 된 제외 관측이 같은 공고의 현행 revision(관측 번호 순 최신, ADR 0065) 관측보다 늦게 받은 것일 때, 현행 `auction_revision_id`와 두 수신 시각 | 공고 응답 `latestObservation`(열린 공고 스냅샷의 활성 build, ADR 0060 결정 3) |

제외 수는 보유율 판정이나 표본 수와 한 비율로 접지 않는다. 해소 판정은 `ingest.backfill_coverage`와 같다(그 관측의
정규화 레코드 하나라도 revision을 얻으면 해소). 미반영 행은 서버가 지금 보여 주는 revision과 `auction_revision_id`가
같을 때만 읽는다.

`mart.build_coverage`는 그 build가 읽은 (지역, 달) 구간의 모집단 보유율을 기록한다. 판정은
`complete`·`partial`·`none`·`unknown` 넷이며 `unknown`은 그 축으로 나뉘어 수집되지 않아 분모를 낼 수
없다는 뜻이다([PDR-0003](../product/decisions/0003-coverage-unknown.md)).

기관 회차의 `item_label`은 원본 `classification.sourceCategoryLabel`의 관측 표시값이다.
`item_code_value_id`가 없어도 라벨을 버리지 않는다. 공개 V1 기관 이력은 `includeItemLabel=true`를
요청한 소비자에게 `itemLabel`을 별도로 전달한다. null은 라벨 미관측, 키 부재는 이전 응답 형태다.
기존 `item`의 코드 관계와 필터는 유지하고 라벨을 분해하거나 같은 문자열이라는 이유로 품목 ID,
필터 또는 차트 연결 집단으로 승격하지 않는다. DB·ingestion 변경과 replay는 필요하지 않다.
기존 strict 소비자는 새 query를 보내지 않아 응답 형태가 유지된다. 서버를 먼저 반영한 뒤 Web이
명시 query를 보내며, 이전 Web으로 되돌려도 기존 응답을 계속 읽는다.

대규모 JSON 결과를 Organization/Auction master 행에 넣지 않는다.

## 8. 시간과 정량 값

canonical 사실은 값의 표현뿐 아니라 의미와 단위를 보존한다. 상세 타입·wire·DB·Python 경계는
[시간·정량 값·Zod 계약](time-and-value-contracts.md)과 [ADR 0021](../adr/0021-zod-portable-contract-hub.md)을
따른다.

- 절대 시점, 달력 날짜, 지역 시각, 경과 시간을 각각 `Instant`, `PlainDate`, `ZonedDateTime`,
  `ElapsedMilliseconds`로 구분한다. 수동 KST offset이나 ambient `Date.now()`가 정책을 소유하지 않는다.
- 금액은 exact decimal amount와 source가 증명한 currency를 함께 저장한다. 비율은 percentage-point와
  ratio를 구분하고 canonical 사실에 floating-point DDL을 사용하지 않는다.
- count와 byte length의 DB bigint는 JavaScript number로 축소하지 않는다. 합성 지표는 `건/업체/년`처럼
  분자·분모·기간을 field와 contract metadata에 기록한다.
- 좌표는 CRS와 provenance를 동반한 관측값이다. 이름 lookup 좌표를 기관 identity나 canonical 위치로
  자동 승격하지 않는다.
- canonical interchange와 HTTP wire authority는 `packages/contracts`의 bounded Zod schema다. source
  Pydantic과 DB/domain 모델은 각 adapter에서 명시적으로 변환하고 normalized Pydantic은 versioned
  JSON Schema에서 생성한다.
- server application `AuctionRecord`는 내부 read port이며 public response나 interchange contract가 아니다.
  공개 응답은 Zod schema에서 추론한 `AuctionV1Response`이고 Drizzle row와 별도로 유지한다.
- Argo Workflows가 실행한 dataplane은 generated normalized contract를 검증한 뒤 Nest HTTP를 거치지
  않고 제한된 ingestor/projector role로 PostgreSQL에 직접 발행한다.

## 9. DDL과 계약

`packages/db`의 Drizzle schema가 DDL 작성의 유일한 원천이다. 생성된 SQL migration을 검토·
커밋하고 같은 Git SHA의 migration image가 배포 전에 적용한다. `schema.sql`과 `db:push`는
목표 구조에서 제거한다. 최신 migration snapshot에서 만든 스키마별 ERD는
[generated/](generated/)에 두며 `pnpm architecture:erd:write`로만 갱신하고 `architecture:check`가
drift를 실패시킨다.

Interchange/API 계약은 `packages/contracts`에서 별도로 정의한다. DB 테이블을 그대로 외부 응답으로
노출하지 않는다. 손으로 작성한 Python Pydantic은 source payload를 담당하고 normalized Pydantic은
Zod가 내보낸 versioned JSON Schema에서 생성한다.

이 foundation은 frontend 화면·상태·정보구조 전환이나 66개 누락 좌표의 이름 lookup backfill을 하지
않는다. frontend는 공동 설계 후 public Zod wire를 runtime parse하고, 좌표는 CRS/provenance 계약을
소비하는 별도 Argo enrichment workflow에서만 보강한다.
