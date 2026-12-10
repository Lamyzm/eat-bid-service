---
id: PRODUCT-BILLING-SPEC
status: draft
canonical_for: billing-contract-draft-and-build-order
last_reviewed: 2026-12-10
review_trigger: adr-0095-accepted-or-first-billing-issue-opened
---

# 요금·결제 명세 초안 (#559)

[ADR 0095](../../adr/0095-billing-ledger-separate-from-pass.md)와 [PDR-0016](../decisions/0016-pricing-performance-fee-with-fixed-option.md)을
구현 단위로 옮긴 초안이다. 이름은 초안이고 구현 PR에서 `packages/contracts`·`packages/db` 관례에 맞춰 정한다. 새 기능 멈춤(2026-12-10) 중이라
구현 issue는 만들지 않고 §5에 단위와 순서만 둔다.

## 1. 표 (`app`, Drizzle만 DDL을 쓴다)

| 표 | 열(초안) | 제약 |
|---|---|---|
| `billing_agreement` | `billing_agreement_id`, `workspace_id`, `plan_kind`(`performance`·`fixed_monthly`·`fixed_monthly_waive_zero`), `fee_ratio`(numeric, 비율), `monthly_cap_amount`, `fixed_monthly_amount`, `currency`, `free_until`(timestamptz, 첫 달 무료 끝), `starts_at`, `ends_at`, `created_by_principal_id`, `created_at`, `memo`, `canceled_at`, `canceled_by_principal_id` | 방식별 필수 열 check(성과형은 요율, 고정은 월 금액). 살아 있는 줄끼리 기간 겹침 금지(`btree_gist` 부분 exclusion, `--custom` 마이그레이션). `starts_at`은 KST 달의 첫날 0시 |
| `billing_profile` | `workspace_id`(PK), `registered_business_id`(세금계산서 받는 사업장), `company_name`, `ceo_name`, `address`, `business_type`, `business_item`, `invoice_email`, `updated_at`, `updated_by_principal_id` | 받는 사업장은 그 계정에 등록된 사업장이어야 한다 |
| `billing_statement` | `billing_statement_id`, `workspace_id`, `billing_month`(KST 달의 첫날, date), `billing_agreement_id`, `calc_version`(`billing-r1`), `computed_at`, `supply_amount`, `vat_amount`, `total_amount`, `currency`, `status`(`draft`·`issued`·`void`), `issued_at`, `issued_by_principal_id`, `due_on`, `voided_at`, `void_reason` | 한 계정·한 달에 `issued`는 하나(부분 unique). `issued` 뒤 금액 열은 바뀌지 않는다(서버가 막고 시험이 지킨다) |
| `billing_statement_line` | `billing_statement_line_id`, `billing_statement_id`, `line_kind`(`fixed`·`award`·`adjustment`·`waiver`·`cap`·`exclusion`), `amount`(부호 있음), `auction_attempt_id`, `award_decision_id`, `observation_id`, `supplier_party_id`, `awarded_amount`, `awarded_at`, `bid_deadline_at`, `adjusts_line_id`, `reason_code`, `operator_note` | `award`·`exclusion` 줄은 낙찰 열 필수. 한 `award_decision_id`는 발행된 청구서 전체에서 `award` 줄 하나 |
| `billing_payment` | `billing_payment_id`, `billing_statement_id`, `method`(`bank_transfer`·`virtual_account`), `amount`, `currency`, `payer_name`, `received_on`, `external_payment_id`, `confirmed_by_principal_id`, `confirmed_at`, `canceled_at`, `canceled_by_principal_id` | `external_payment_id` 유일(웹훅 재전송 방어) |
| `billing_tax_invoice` | `billing_tax_invoice_id`, `billing_statement_id`, `kind`(`original`·`amendment`), `amends_tax_invoice_id`, `written_on`, `supply_amount`, `vat_amount`, `nts_approval_number`, `issuer`(`hometax_manual`·`popbill`), `external_key`, `status`, `recorded_by_principal_id`, `recorded_at` | 한 청구서에 `original`은 하나 |

- 금액은 `numeric(18,0)` 원 단위 + `currency char(3)`이다. 낙찰 금액은 원천 `numeric(18,2)`를 그대로 옮긴다.
- 요율은 ratio(0.005)로 저장하고 화면에서 `0.5%`로 그린다. percentage-point 타입과 섞지 않는다(AGENTS 15).
- 이 표들은 운영자 행동 기록(`operator_event`)에도 한 줄씩 남긴다.

## 2. 청구서 계산 (`billing-r1`)

입력: 계정, 청구 달 M(KST), 그 달 1일에 살아 있는 약정 줄.

1. **대상 낙찰 후보:** 계정에 등록된 사업장(값 계산 대상 view와 같은 사업자번호→업체 대조) × 하한율 90% 공고 × 마감 시각이 이용권 기간 안 ×
   그 마감 달에 그 업체가 값 build의 계산한 업체 집합에 있음 × 최신 개정본의 `award_decision` × 그 낙찰을 처음 관측한 시각이 M 안.
2. **지난 달 빠진 것:** 1과 같은 조건인데 관측 시각이 M보다 앞이고, 발행된 어느 청구서에도 `award` 줄이 없는 낙찰. `award` 줄로 넣고 `reason_code`를
   `late_observation`으로 둔다.
3. **바뀐 것:** 발행된 `award` 줄의 공고에서 최신 개정본의 낙찰 업체·금액이 바뀌었으면 차액을 `adjustment` 줄로 둔다(업체가 바뀌면 전액 음수).
4. **수동 제외:** 운영자가 `draft`에서 줄을 제외하면 `exclusion` 줄(같은 금액 음수)과 사유 코드(`forfeited`·`succeeded`·`observation_error`·`other`)를 둔다.
5. **수수료:** 대상 낙찰 합(1+2+3+4) × 요율을 원 단위로 버린다. 첫 달 무료 기간(`free_until` 전 마감)인 낙찰 몫을 `waiver` 줄로 빼고, 남은 금액이
   상한을 넘으면 넘는 몫을 `cap` 줄로 뺀다. 음수가 되면 0원 청구서로 두고 남은 음수는 다음 달로 넘기지 않는다(조정은 운영자가 따로 정한다).
6. **고정:** `fixed_monthly`는 `fixed` 한 줄. `fixed_monthly_waive_zero`는 1의 대상 낙찰이 0건이면 `waiver` 줄로 0원.
7. **세액:** 공급가액 × 10%를 원 단위로 버린다. 합계 = 공급가액 + 세액.
8. **납기:** 청구 달 다음 달의 말일.

같은 입력이면 같은 줄이 나와야 한다. 고정 입력 시험(운영 자료 모양, 개정본 바뀜·늦은 관측·포기 제외·첫 달 무료·상한 포함)이 이를 지킨다.

## 3. 계약 operation (초안, `packages/contracts`가 권위)

| operationId | 누가 | 하는 일 |
|---|---|---|
| `getMyBillingSummary` | 고객 | 지금 약정 한 줄(요율·상한·첫 달 무료 끝), 이번 달 진행 중 대상 낙찰 줄과 예상 금액, 지난 청구서 목록(달·합계·상태) |
| `getMyBillingStatement` | 고객 | 청구서 한 장: 금액, 줄(운영자 메모 빼고 제외 줄은 `청구하지 않음`), 입금 계좌, 세금계산서 승인번호 |
| `upsertMyBillingProfile` | 고객 | 세금계산서 받는 사업장·상호·대표자·주소·업태·종목·이메일 |
| `getOperatorBillingAgreement` · `createBillingAgreement` · `cancelBillingAgreement` | 운영자 | 약정 보기·만들기(가격표 기본값 채움)·오늘 만든 줄 무르기 |
| `createBillingStatementDrafts` | 운영자 | 지난달 청구서 초안을 고객마다 만든다(같은 달 다시 누르면 `draft`만 다시 계산) |
| `excludeBillingStatementLine` | 운영자 | `draft`의 낙찰 줄 제외(사유 코드 필수) |
| `issueBillingStatement` · `voidBillingStatement` | 운영자 | 발행, 세금계산서 전이면 무르기 |
| `recordBillingPayment` · `cancelBillingPayment` | 운영자 | 입금 맞추기(금액·입금자·입금일), 오늘 기록한 줄 무르기 |
| `recordBillingTaxInvoice` | 운영자 | 홈택스 승인번호 기록(1단계) |
| `receivePaymentWebhook` | 포트원(2단계) | 서명 검증 → 포트원 API 재조회 → 금액 대조 → `billing_payment` 한 줄 |

- 고객 operation은 자기 계정만 읽는다. 이용권이 없는 계정도 자기 청구서는 본다(미납 고객이 금액을 봐야 낸다).
- 응답에 새 key를 더할 때는 opt-in query로 한다(옛 web과 섞이는 배포 순서, 2026-10 사고 기록).

## 4. 화면 (고객)

시안: <https://claude.ai/artifact/EopvM4sLwuxjpUho388jre> (판 A 내 계정 → 요금 · B 청구서 상세 · C 이용권 없음·만료 블록)

- **`내 계정 → 요금`**
  - 머리 줄: `요금` · `낙찰 금액의 0.5% · 한 달 최대 20만 원` · 첫 달이면 칩 `첫 달 무료 · 12-31까지`.
  - `이번 달` 카드: `낙찰 N건 · 낙찰 금액 합` · `예상 청구 금액`(상한·무료 반영) · 줄 표(마감일·학교·사업장·낙찰 금액).
  - `청구서` 표: 달 · 합계 · 상태(`납부 전`·`납부`·`무름`) · 납기. 줄을 누르면 상세.
- **청구서 상세**
  - 금액 묶음: 공급가액 · 부가세 · 합계 · 납기 · 입금 계좌(운영 설정) · 세금계산서 승인번호.
  - 줄 표: 마감일 · 학교 · 사업장 · 낙찰 금액 · 비고(`지난달 늦게 확인`·`조정`·`청구하지 않음`). 표 아래 계산 줄: `낙찰 금액 합 × 0.5%` → `첫 달 무료` → `한 달 최대` → 공급가액.
- **`이용권 없음`·만료 자리**: 기존 연락처·입금 계좌 아래 가격 한 줄.
- 글 규칙: 라벨+값만, 금액은 원 단위 쉼표, 날짜는 `12-31`(올해 아니면 연도). 상태 말은 [`state-words.md`](../state-words.md)에 더한다.

운영자 화면은 #558이 소유한다. 필요한 동작: 고객 줄의 약정·청구 상태(`납부 전 N일`), 지난달 청구서 만들기, 초안 줄 훑기·제외, 발행, 입금 맞추기,
월 고정 고객의 "이용권 연장 채우기", 승인번호 기록.

## 5. 구현 단위와 순서 (새 기능 멈춤이 풀린 뒤)

| 순서 | 단위 | 끝 조건 | 먼저 필요한 것 |
|---|---|---|---|
| 0 | 조사: 낙찰 포기·승계가 원천(`award_decision` 개정·상태 코드, `docs/audit-source`)에 보이는지 | 판정 문서 한 장, 보이면 §2-4를 자동 제외로 바꾸는 안 | — |
| 1 | 표 여섯 + 마이그레이션 + `domain-and-data.md`·`c4.md` | 통합 시험이 겹침 제약·유일 제약을 지킨다 | ADR 0095 Accepted |
| 2 | 청구서 계산 use case(`billing-r1`) + 고정 입력 시험 | 같은 입력 같은 줄, §2 경우 전부 | 1 |
| 3 | 운영자 operation(약정·초안·제외·발행·무르기·입금·승인번호) | contracts·endpoint lint 통과 | 2, #558 화면 자리 |
| 4 | 고객 `내 계정 → 요금`·청구서 상세 + 가격 한 줄 | 시안 대조, design-judge 통과 | 3, PDR-0016 Active |
| 5 | (2단계) 포트원 가상계좌 + 웹훅 | 테스트 모드로 청구서→가상계좌→웹훅→입금 줄 | PG 계약, 고객 30곳 신호 |
| 6 | (2단계) 팝빌 정발행·수정 | 테스트 환경으로 발행·마이너스 수정 | 팝빌 계약 |

1~4는 한 줄로 이어지는 일이라 한 세션이 차례로 맡는 편이 낫다. 0은 언제든 따로 할 수 있다.
