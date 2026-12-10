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
| `billing_agreement` | `billing_agreement_id`, `workspace_id`, `plan_kind`(`performance`·`fixed_monthly`·`fixed_monthly_waive_zero`), `fee_ratio`(numeric, 비율), `monthly_cap_amount`, `fixed_monthly_amount`, `currency`, `free_until`(timestamptz, 첫 달 무료 끝), `starts_at`, `ends_at`, `created_by_principal_id`, `created_at`, `memo`, `canceled_at`, `canceled_by_principal_id` | 방식별 필수 열 check(성과형은 요율, 고정은 월 금액). 살아 있는 줄끼리 기간 겹침 금지(`btree_gist` 부분 exclusion, `--custom` 마이그레이션). 첫 줄은 아무 날, 앞 줄을 잇는 줄은 KST 달의 첫날 0시(서버가 막고 시험이 지킨다) |
| `billing_firm_assignment` | `billing_firm_assignment_id`, `supplier_party_id`, `workspace_id`, `starts_at`, `ends_at`, `created_by_principal_id`, `created_at`, `canceled_at` | 한 업체의 살아 있는 줄끼리 기간 겹침 금지. 후보 계정이 둘 이상일 때만 읽는다(ADR 0095 결정 3) |
| `billing_exclusion` | `billing_exclusion_id`, `auction_attempt_id`, `reason_code`(`forfeited`·`succeeded`·`observation_error`·`no_value`·`other`), `status`(`requested`·`active`·`rejected`), `requested_by_principal_id`(고객 포기 알림), `operator_note`, `created_by_principal_id`, `created_at`, `decided_by_principal_id`, `decided_at`, `canceled_at`, `canceled_by_principal_id` | 한 회차에 살아 있는 줄 하나(부분 unique). `active`만 계산에 들어간다. 청구서 줄이 아니라 사실이라 모든 재계산에 똑같이 적용된다 |
| `billing_profile` | `registered_business_id`(PK, `app.registered_business`), `company_name`, `ceo_name`, `address`, `business_type`, `business_item`, `invoice_email`, `updated_at`, `updated_by_principal_id` | 세금계산서는 낙찰한 사업장마다 나가므로 사업장마다 한 줄 |
| `billing_statement` | `billing_statement_id`, `workspace_id`, `billing_month`(KST 달의 첫날, date), `billing_agreement_id`, `calc_version`(`billing-r1`), `computed_at`, `as_of_auction_revision_id`(계산에 쓴 개정본 id 상한), `supply_amount`, `vat_amount`, `prior_credit_amount`(지난 청구 감액), `total_amount`, `currency`, `status`(`draft`·`issued`·`void`), `issued_at`, `issued_by_principal_id`, `due_on`, `voided_at`, `void_reason` | 한 계정·한 달에 `issued`는 하나(부분 unique). `issued` 뒤 금액 열은 바뀌지 않는다(서버가 막고 시험이 지킨다) |
| `billing_statement_line` | `billing_statement_line_id`, `billing_statement_id`, `line_kind`(`fixed`·`award`·`exclusion`·`waiver`·`cap`·`correction`), `amount`(부호 있음), `auction_attempt_id`, `award_decision_id`(근거 열), `supplier_party_id`, `registered_business_id`, `awarded_amount`, `bid_deadline_at`, `account_pass_id`, `ledger_missing`(boolean, `장부 없음`), `first_shown_rate`(드린 값, 기초금액 대비 %, `numeric(8,4)`), `exclusion_id`, `corrects_month`, `correction_vat_amount`, `applied_to_statement_id`, `reason_code`, `operator_note` | `award`·`exclusion` 줄은 낙찰 열 필수, `correction` 줄은 `corrects_month` 필수. 회차 단위 유일 제약은 두지 않는다 — 회차는 마감 달 하나의 달 계산에서만 세인다 |
| `billing_payment` | `billing_payment_id`, `billing_statement_id`, `registered_business_id`(낸 사업장), `method`(`bank_transfer`·`virtual_account`·`refund`), `amount`(돌려준 돈은 음수), `currency`, `payer_name`, `received_on`, `external_payment_id`, `confirmed_by_principal_id`, `confirmed_at`, `canceled_at`, `canceled_by_principal_id` | `external_payment_id` 유일(웹훅 재전송 방어). 사업장마다 그 사업장 세금계산서 금액에 맞춘다 |
| `billing_tax_invoice` | `billing_tax_invoice_id`, `billing_statement_id`, `registered_business_id`(받는 사업장), `kind`(`original`·`amendment`), `amends_tax_invoice_id`, `written_on`, `supply_amount`, `vat_amount`, `nts_approval_number`, `issuer`(`hometax_manual`·`popbill`), `external_key`, `status`, `recorded_by_principal_id`, `recorded_at` | 한 청구서·한 사업장에 `original`은 하나 |

- 금액은 `numeric(18,0)` 원 단위 + `currency char(3)`이다. 낙찰 금액은 원천 `numeric(18,2)`를 그대로 옮긴다.
- 요율은 ratio(0.005)로 저장하고 화면에서 `0.5%`로 그린다. `드린 값`은 장부의 기초금액 대비 %(89.685) 그대로다. 둘을 percentage-point 타입과 섞지 않는다(AGENTS 15).
- 청구 행동의 기록은 이 표들 자체다(행을 지우지 않고 상태·시각 열로 남긴다). `app.operator_event`는 알림 outbox라 여기에 쓰지 않는다.
- 이용권 사유 `계약`: `app.account_pass`와 `app.account_pass_event`의 사유 check를 같은 마이그레이션에서 고친다.

## 2. 청구서 계산 (`billing-r1`, ADR 0095 결정 3~5)

입력: 계정, 청구 달 M(KST), 기준 개정본 `as_of_auction_revision_id`(계산을 시작할 때 `core.auction_revision` id의 최댓값).
공고 = 회차(`auction_attempt_id`)이고, 낙찰·마감은 기준 개정본 이하의 개정본 중 ADR 0065 순서의 최신에서 읽는다.

**달 계산 `fee(계정, P)`** — 어느 달 P든 같은 함수다.

1. **대상 낙찰:** 최신 개정본의 `award_decision`이 낙찰 × 그 개정본의 `deadline_at`이 P(KST) 안 × 하한율 90% 공고 × 낙찰 업체가 마감 시각에 그 계정에
   등록돼 있었음(`registered_at ≤ 마감 < revoked_at`, 값 계산 대상 view와 같은 사업자번호→업체 대조) × 마감 시각이 취소되지 않은 이용권 줄 기간 안이고
   약정 줄이 살아 있음.
2. **운영자 확인 줄(청구도 감액도 하지 않음):** `deadline_at`이 빈 회차, 낙찰이 있던 회차인데 최신 개정본에 낙찰 행이 없음, 사업자번호 하나가 eaT 업체 둘에 대조됨,
   후보 계정이 둘 이상인데 `billing_firm_assignment`가 없음.
3. **청구 계정:** 1을 만족하는 계정이 하나면 그 계정, 둘 이상이면 `billing_firm_assignment`가 가리키는 계정. 다른 후보 계정에는
   `exclusion` 0원 줄(`reason_code` = `billed_elsewhere`, 화면 말 `다른 계정 청구`)을 둔다.
4. **제외:** `active`인 `billing_exclusion`이 있는 회차는 `exclusion` 줄(같은 금액 음수)로 둔다. 고객 화면 말은 `낙찰 포기`·`계약 승계`·`확인 오류`·`값 없음`·`기타`다.
5. **장부 신호:** 값 장부(`app.bid_display_record`)에 그 회차·그 계정의 줄(업체 = 낙찰 업체 또는 비어 있음)이 없으면 `ledger_missing`을 켠다. 대상에서 빼지는 않는다.
   있으면 `first_served_at`이 가장 이른 줄의 `first_base_relative_rate`를 `first_shown_rate`에 옮긴다.
6. **수수료:** 청구 대상 낙찰 합 × P의 약정 요율을 원 단위로 한 번 버린다. P의 첫 달 무료 기간(`free_until` 전 마감)인 낙찰 몫을 `waiver` 줄로 빼고,
   남은 금액이 P의 상한을 넘으면 넘는 몫을 `cap` 줄로 뺀다. 이것이 P의 공급가액이다.
7. **고정:** `fixed_monthly`는 `fixed` 한 줄. `fixed_monthly_waive_zero`는 1의 대상 낙찰이 0건이면 `waiver` 줄로 0원.
8. **세액:** 공급가액을 12의 사업장 몫으로 나눈 뒤 사업장마다 몫 × 10%를 원 단위로 버리고, 그 합을 청구서 세액으로 한다(세금계산서 세액 합 = 청구서 세액).

**청구서 M 초안**

9. M의 줄 = `fee(계정, M)`의 줄.
10. **고침:** 지난 12개월의 각 달 P에 대해 `fee_now(P)`의 공급가액·세액과 `이미 청구한 금액(P)`(P 청구서 + P를 가리키는 발행된 `correction` 줄)의 차를 구한다.
    0이 아니면:
    - P에 세금계산서가 없으면 P 청구서를 `void` 하고 다시 만들도록 운영자에게 띄운다(`correction` 줄 없음).
    - 늘어났으면 M에 양수 `correction` 줄(`corrects_month` = P, 화면 말 `지난 달 고침 · P월`)을 붙인다. 공급가액에 들어간다.
    - 줄어들었으면 P의 마이너스 수정세금계산서를 함께 기록한다. P가 납부 전이면 `applied_to_statement_id` = P로 P의 납부할 금액에서 빼고, 납부 뒤면
      `applied_to_statement_id` = M으로 M의 `prior_credit_amount`(`지난 청구 감액`)에 더한다. 두 달 안에 뺄 청구서가 없으면 `refund` 입금 줄로 돌려준다.
    늦게 확인된 낙찰, 개정본에서 업체·금액이 바뀐 회차(다른 고객 계정에는 양수로 잡힌다), 나중에 남긴 제외가 모두 이 한 길로 들어온다.
    P의 상한·무료로 다시 계산하므로 P의 몫은 상한을 넘지 않는다.
11. **합계:** 공급가액(9 + 양수 `correction`) + 세액 − 지난 청구 감액. 사업장마다 낼 돈 = 그 사업장 공급가액 + 세액 − 그 사업장에 붙은 감액.
    납부 판정은 사업장마다 "그 사업장 입금 합 ≥ 그 사업장 낼 돈"이고, 모든 사업장이 차면 청구서가 `납부`다. 입금 사업장과 세금계산서 사업장이 같게 하려는 것이다.
12. **세금계산서:** 청구서 하나에서 낙찰한 사업장마다 하나. 그달 몫(9)은 그달 낙찰 금액 비율로 나눈다: 사업장 몫 = 그달 몫 × 그 사업장 낙찰 금액 ÷ 그달 낙찰 금액 합
    (원 단위 버림), 남은 원은 낙찰 금액이 가장 큰 사업장. `correction` 줄은 원래 달 P를 같은 방법으로 다시 나눈 사업장별 차이를 그 사업장에 더한다
    (차액이 난 사업장이 받는다). 월 고정은 계정이 고른 사업장 하나. 공급시기·수정 사유 코드·나눔은 세무사 확인 뒤 확정한다.
13. **납기:** 청구 달 다음 달의 말일.

같은 기준 개정본·같은 입력이면 같은 줄이 나와야 한다. 고정 입력 시험(운영 자료 모양: 개정본 바뀜·업체가 다른 고객으로 바뀜·늦게 확인(원래 달 상한에 닿은 경우 포함)·
포기 제외 뒤 개정본 바뀜·첫 달 무료·상한·후보 계정 둘(지정 있음/없음)·마감 빈칸·최신 개정본 낙찰 없음·장부 업체 빈칸·납부 전 감액·사업장 둘 나눔)이 이를 지킨다.

## 3. 계약 operation (초안, `packages/contracts`가 권위)

| operationId | 누가 | 하는 일 |
|---|---|---|
| `getMyBillingSummary` | 고객 | 지금 약정 한 줄(요율·상한·첫 달 무료 끝), 이번 달 진행 중 대상 낙찰 줄과 예상 금액, 지난 청구서 목록(달·합계·상태) |
| `getMyBillingStatement` | 고객 | 청구서 한 장: 금액, 줄(운영자 메모 빼고 제외 줄은 `청구하지 않음`), 입금 계좌, 세금계산서 승인번호 |
| `upsertMyBillingProfile` | 고객 | 등록 사업장마다 세금계산서 받는 정보(상호·대표자·주소·업태·종목·이메일) |
| `getOperatorBillingAgreement` · `createBillingAgreement` · `cancelBillingAgreement` | 운영자 | 약정 보기·만들기(가격표 기본값 채움)·오늘 만든 줄 무르기 |
| `createBillingStatementDrafts` | 운영자 | 지난달 청구서 초안을 고객마다 만든다(같은 달 다시 누르면 `draft`만 다시 계산) |
| `reportMyForfeitedAward` | 고객 | 자기 계정 낙찰 회차에 `requested` 제외(사유 `forfeited`)를 남긴다 |
| `createBillingExclusion` · `decideBillingExclusion` · `cancelBillingExclusion` | 운영자 | 회차 제외(사유 코드 필수)·고객 알림 받기/물리기·무르기. 다음 계산부터 모든 달에 적용 |
| `setBillingFirmAssignment` | 운영자 | 후보 계정이 둘인 업체의 청구 계정 정하기(기간) |
| `issueBillingStatement` · `voidBillingStatement` | 운영자 | 발행, 세금계산서 전이면 무르기 |
| `recordBillingPayment` · `cancelBillingPayment` | 운영자 | 사업장별 입금 맞추기(금액·입금자·입금일)·돌려준 돈(음수), 오늘 기록한 줄 무르기 |
| `recordBillingTaxInvoice` | 운영자 | 사업장별 홈택스 승인번호 기록(1단계), 수정세금계산서 포함 |
| `receivePaymentWebhook` | 포트원(2단계) | 서명 검증 → 포트원 API 재조회 → 금액 대조 → `billing_payment` 한 줄 |

- 고객 operation은 자기 계정만 읽는다. 이용권이 없는 계정도 자기 청구서는 본다(미납 고객이 금액을 봐야 낸다).
- 응답에 새 key를 더할 때는 opt-in query로 한다(옛 web과 섞이는 배포 순서, 2026-10 사고 기록).

## 4. 화면 (고객)

시안: <https://claude.ai/artifact/EopvM4sLwuxjpUho388jre> (판 A 내 계정 → 요금 · B 청구서 상세 · C 이용권 없음·만료 블록)

- **`내 계정 → 요금`** (`내 계정` 아래 쪽 링크 `사업장 · 요금`, 지금 쪽에 `aria-current="page"`. 탭 역할을 쓰지 않는다)
  - **맨 위 `낼 돈`**(납부 전 청구서가 있을 때만): `2027년 1월` · 합계(가장 큰 숫자) · 납기 · 사업장마다 `사업장 · 낼 돈 · 입금자명` 줄 · 입금 계좌 · 청구서 링크.
    "이번 달에 얼마 내나"의 답은 이 칸 하나다. 진행 중인 달의 예상 금액은 이 아래로 내린다.
  - 머리 줄: `요금` · `낙찰 금액의 0.5% · 계정당 한 달 최대 200,000원 · 부가세 별도` · 첫 달이면 `첫 달 무료 · 12-31까지` 칸 · `이용권 끝`(계약 12개월의 끝 날짜).
  - `이번 달` 카드: `낙찰 N건 · 낙찰 금액 합` · `청구 예정 · 부가세 별도`(상한·무료 반영) · 줄 표(마감일·학교·공고·사업장·드린 값·낙찰 금액 · `포기 알림`).
    `포기 알림`을 누르면 그 회차에 `requested` 제외가 생기고 줄에 `포기 알림 · 확인 전`이 붙는다. 운영자가 받으면 `청구하지 않음 · 낙찰 포기`가 된다.
  - `청구서` 표: 달 · 청구 낙찰 건수 · 합계 · 납기 · 상태(`납부 전`·`납부`·`무름`·`첫 달 무료`). 줄을 누르면 상세.
- **청구서 상세**
  - 금액 묶음: 공급가액 · 부가세 · 지난 청구 감액(있을 때) · 합계 · 납기.
  - 입금 묶음: 입금 계좌(`[은행] [계좌번호] · 예금주 [예금주]`, 운영 설정) · 사업장마다 한 줄 표(사업장 · 공급가액 · 부가세 · 낼 돈 · 입금자명 · 세금계산서 발행일 · 승인번호).
    입금자명은 그 사업장 상호다. 사업장마다 자기 통장에서 자기 몫을 낸다.
  - 머리: `낙찰 N건 · 청구 M건`(제외 줄이 있으면 둘이 다르다), 지난 달 고침이 있으면 `· 고침 K건`.
  - 줄 표: 마감일 · 학교 · 공고 · 사업장 · **드린 값**(§2-5의 첫 값, 기초금액 대비 %. 장부에 없으면 `—`) · 낙찰 금액 · 비고.
    **공고 칸은 링크다:** 누르면 그 공고의 결과 화면(하한선·1등·드린 값·넣은 값이 이미 있는 `결과` 쪽 공고 상세)이 열린다. 청구 규칙은 넣은 값을 보지 않지만,
    "원래 딸 공고였나"를 사장님이 스스로 따질 길은 연다.
    비고 낱말: `청구하지 않음 · 낙찰 포기` · `청구하지 않음 · 계약 승계` · `청구하지 않음 · 확인 오류` · `청구하지 않음 · 값 없음` · `청구하지 않음 · 다른 계정 청구` · `청구하지 않음`(기타). 운영자 메모 원문은 보이지 않는다.
  - 표 아래 계산 줄: `낙찰 금액 합` → `× 0.5%` → `첫 달 무료 −N원`(있을 때) → `한 달 최대 −N원`(상한에 닿은 달만) → 그달 몫 → `지난 달 고침` → 공급가액.
  - `지난 달 고침` 줄은 값을 함께 보인다: `12월 · 낙찰 1건 · 3,860,000원 · +19,300원`. 누르면 그 달의 바뀐 회차 줄이 보인다.
- **`이용권 없음`**: `요금`(`낙찰 금액의 0.5% · 계정당 한 달 최대 200,000원 · 부가세 별도 · 첫 달 무료`)·`문의` 두 줄(PDR-0016 결정 8).
  **`이용권 만료`**: `만료일`(기간이 끝남) 또는 `해지일`(미납 해지) · 요금(`첫 달 무료`를 뺀 꼴) · 납부 전 청구서(달·합계, 누르면 상세) · 입금 계좌 · 사업장별 입금자명 · 문의.
  이용권이 없는 계정의 사이트는 `내 계정`만 열린다(ADR 0089 결정 7). 그 틀 안의 블록이다.
- 글 규칙: 라벨+값만, 금액은 원 단위 쉼표, 날짜는 `12-31`(올해 아니면 연도), 날짜·금액 칸은 고정폭 숫자.
- **상태 사전에 더할 말**(구현 단위 4와 같은 변경에서 [`state-words.md`](../state-words.md)·`packages/state-words`에 넣는다):
  `bill.unpaid` 납부 전 · `bill.paid` 납부 · `bill.void` 무름 · `bill.first-month` 첫 달 무료 · `bill.line-excluded` 청구하지 않음(+ 이유 낱말 다섯) ·
  `bill.correction` 지난 달 고침 · `bill.prior-credit` 지난 청구 감액 · `bill.forfeit-requested` 포기 알림 · 확인 전. `value.pass-waiting`의 꼴을 `요금`·`문의`로 바꾸고 "금액은 적지 않는다"(§3 105행)를
  "청구 금액은 청구서에만 적는다"로 고친다.

운영자 화면은 #558이 소유한다. 필요한 동작: 고객 줄의 약정·청구 상태(`납부 전 N일`), 지난달 청구서 만들기, 초안 줄 훑기·제외, 발행, 입금 맞추기,
월 고정 고객의 "이용권 연장 채우기", 승인번호 기록.

## 5. 구현 단위와 순서 (새 기능 멈춤이 풀린 뒤)

| 순서 | 단위 | 끝 조건 | 먼저 필요한 것 |
|---|---|---|---|
| 0 | 조사: 낙찰 포기·승계가 원천(`award_decision` 개정·상태 코드, `docs/audit-source`)에 보이는지 | 판정 문서 한 장, 보이면 §2-4를 자동 제외로 바꾸는 안 | — |
| 1 | 표 여덟 + 이용권 사유 check + 마이그레이션 + `domain-and-data.md`·`c4.md` | 통합 시험이 겹침 제약·유일 제약을 지킨다 | ADR 0095 Accepted |
| 2 | 청구서 계산 use case(`billing-r1`) + 고정 입력 시험 | 같은 입력 같은 줄, §2 경우 전부 | 1 |
| 3 | 운영자 operation(약정·초안·제외·발행·무르기·입금·승인번호) | contracts·endpoint lint 통과 | 2, #558 화면 자리 |
| 4 | 고객 `내 계정 → 요금`·청구서 상세 + 가격 한 줄 | 시안 대조, design-judge 통과 | 3, PDR-0016 Active |
| 5 | (2단계) 포트원 가상계좌 + 웹훅 | 테스트 모드로 청구서→가상계좌→웹훅→입금 줄 | PG 계약, 고객 30곳 신호 |
| 6 | (2단계) 팝빌 정발행·수정 | 테스트 환경으로 발행·마이너스 수정 | 팝빌 계약 |

1~4는 한 줄로 이어지는 일이라 한 구현 세션이 차례로 맡는 편이 낫다. 0은 언제든 따로 할 수 있다.

**역할 분리(모든 단위에 적용).** 구현자와 리뷰어는 다른 세션이다.
- 각 단위의 PR 전에 그 코드를 쓰지 않은 리뷰어 둘이 본다. 하나는 반증 리뷰, 하나는 사장님 실사용 관점 리뷰다.
- 리뷰어에게는 산출물과 요구사항(이 명세·ADR 0095·PDR-0016)만 준다. 결론이나 "통과시켜 달라"는 말은 주지 않고, "왜 틀렸는지 찾아라"로 맡긴다.
- 고친 뒤 재검토는 처음 리뷰어가 아니라 새 리뷰어가 한다.
- 4(고객 화면)의 시안 수정은 디자이너 에이전트가 맡는다. 구현 세션은 시안을 고치지 않고 따르기만 한다.
- 2는 사람이 돈을 받는 계산이라 반증 리뷰어가 §2 경우마다 고정 입력을 하나씩 따로 세워 본다.
