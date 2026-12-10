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
| `billing_agreement` | `billing_agreement_id`, `workspace_id`, `plan_kind`(`performance`·`fixed_monthly`·`fixed_monthly_waive_zero`), `fee_ratio`(numeric, 비율), `monthly_cap_amount`, `fixed_monthly_amount`, `fixed_invoice_billing_profile_id`, `currency`, `free_until`(계정의 첫 성과형 줄에만, 무료 마지막 날 다음 날 0시 KST — 그 시각 전 마감만 무료, 무료 판정은 계정 단위), `starts_at`, `ends_at`, `created_by_principal_id`, `created_at`, `memo`, `canceled_at`, `canceled_by_principal_id` | 방식별 필수 열 check. `free_until`은 계정의 첫 성과형 줄에만. 첫 성과형 줄의 시작 말고는 시작·끝이 KST 달의 첫날 0시. 살아 있는 줄끼리 기간 겹침 금지(`btree_gist` 부분 exclusion, `--custom` 마이그레이션). 끝은 그 약정으로 청구한 마지막 마감보다 앞으로 못 당기고, 청구 줄이 쓴 약정은 취소 금지. `fixed_invoice_billing_profile_id`는 그 약정의 살아 있는 약정 사업자여야 한다(만들 때와 발행 때 확인, 빠졌으면 발행을 막음) |
| `billing_agreement_event` | `billing_agreement_event_id`, `billing_agreement_id`, `billing_agreement_firm_id`(사업자 줄이면), `event_kind`(`created`·`ended`·`corrected`·`canceled`), `previous_ends_at`, `new_ends_at`, `reason`, `actor_principal_id`, `occurred_at` | 끝을 정하거나 정정하는 동작과 같은 transaction에서 쓴다. 지우지 않는다. 다시 판정이 바뀐 이유를 재현하는 근거 |
| `billing_agreement_firm` | `billing_agreement_firm_id`, `billing_agreement_id`, `billing_profile_id`, `starts_at`, `ends_at`, `created_by_principal_id`, `created_at`, `canceled_at` | 한 청구 사업자는 같은 시각에 살아 있는 줄 하나(기간 exclusion). 기간은 약정 기간 안. 넣을 때 그 번호가 그 계정에 등록돼 있는지 동작이 확인한다(등록 줄 id는 묶지 않음). 청구 줄이 쓴 줄은 취소 금지(끝만 정함). 끝나면 그 사업자의 넘김을 정산한다(§2-15) |
| `billing_exclusion` | `billing_exclusion_id`, `workspace_id`, `auction_attempt_id`, `supplier_party_id`(요청 때의 낙찰 업체, 판정 스냅샷), `award_decision_id`(그때의 최신 낙찰 행 스냅샷), `reason_code`(`forfeited`·`succeeded`·`observation_error`·`no_value`·`review`·`other`. `no_value`는 발행 transaction이 굳혀 쓴다, `review`는 운영자 확인 결정), `status`(`requested`·`active`·`rejected`·`withdrawn`), `requested_by_principal_id`, `customer_note`(고객이 `기타`로 요청할 때 적는 짧은 글, 운영자만 봄), `operator_note`, `created_by_principal_id`, `created_at`, `decided_by_principal_id`, `decided_at` | (계정, 회차, 낙찰 업체)에 `requested`·`active` 줄 하나(부분 unique, 계산도 계정별 — 한 계정의 `no_value`가 다른 계정 판정을 막지 않게). `no_value`·`review`의 `withdrawn`은 "청구한다"는 결정으로 남는다. `active`만, 그리고 지금 최신 낙찰 행이 스냅샷 `award_decision_id`와 같을 때만 계산에 들어간다. 낙찰 행이 바뀌면 `review` 메모 줄 |
| `billing_profile` | `billing_profile_id`(PK), `business_number`(정규화 10자리, unique 대조 키), `company_name`, `ceo_name`, `address`, `business_type`, `business_item`, `invoice_email`, `updated_at`, `updated_by_principal_id` | 사업자번호 하나에 한 줄. `supplier_party_id`는 저장하지 않고 읽을 때 `core`에서 대조한다(ADR 0032 §7) |
| `billing_statement` | `billing_statement_id`, `workspace_id`, `billing_month`(KST 달의 첫날, date), `calc_version`(`billing-r1`), `computed_at`, `supply_amount`, `vat_amount`, `total_due_amount`, `currency`, `status`(`draft`·`issued`·`void`), `issued_at`, `issued_by_principal_id`, `due_on`, `voided_at`, `void_reason` | 한 계정·한 달에 `issued`는 하나(부분 unique). 초안은 청구 줄을 쓰지 않는 임시 행이고 버리면 `void`. 승인번호나 `exported_at`이 있는 세금계산서, 또는 입금이 붙은 청구서는 `void` 금지 |
| `billing_charge` | `billing_charge_id`, `workspace_id`, `billing_profile_id`, `supplier_party_id`(판정 때의 업체 스냅샷), `charge_kind`(`award`·`fixed`·`reversal`), `auction_attempt_id`, `award_decision_id`, `awarded_amount`, `bid_deadline_at`, `deadline_month`, `billing_agreement_id`, `billing_agreement_firm_id`, `bid_display_record_id`(근거 장부 줄), `raw_fee_amount`, `cap_amount`(그 칸의 상한, 칸에 처음 쓴 성과형 줄이 굳히고 — 되돌려져도 — 뒤 줄은 따름), `fee_amount`, `reduced_by`(`free`·`cap`·`fixed`·null), `reversed_at`(쓴 뒤 바뀌는 유일한 열, 되돌림 줄과 같은 transaction에서만), `reverses_charge_id`, `reversal_reason`(`winner_changed`·`amount_changed`·`deadline_changed`·`floor_changed`·`excluded`·`count_changed`·`cap_refilled`·`statement_voided`·`operator`), `calc_version`, `billing_statement_id`, `applied_to_statement_id`(되돌림을 뺀 청구서: 원래 청구서 또는 넘김 받은 청구서), `award_count`(`fixed_monthly_waive_zero`의 그달 대상 낙찰 건수), `included_by_principal_id`(값 없음을 운영자가 청구로 돌렸을 때), `shown_rate`(드린 값, 기초금액 대비 %, `numeric(8,4)`), `shown_method`, `created_at` | **회차마다 되돌려지지 않은 `award` 줄 하나(모든 계정 통틀어, 부분 unique는 `reversed_at`이 없는 줄에)**. 되돌림 줄은 원래 줄을 가리키고 원래 줄에 `reversed_at`을 적는다. (약정, 달)마다 되돌려지지 않은 `fixed` 하나. 종류별 열 check: `award`는 회차·`award_decision_id` 필수, 근거 장부 줄은 `included_by_principal_id`가 없을 때 필수, `fixed`는 회차 없음·`award_count` 필수(waive_zero), `reversal`은 `reverses_charge_id`·`reversal_reason` 필수 |
| `billing_statement_note` | `billing_statement_id`, `note_kind`(`review`·`excluded`·`no_value`·`not_target`), `auction_attempt_id`, `reason_code` | 초안·청구서에 보이는 0원 줄(운영자 확인·제외·값 없음·하한율이 90이 아닌 약정 사업장 낙찰). 돈을 담지 않는다 |
| `billing_carry` | `billing_carry_id`, `workspace_id`, `billing_profile_id`, `from_statement_id`, `to_statement_id`(다음 발행 때 채움), `amount`, `canceled_at`(나온 청구서를 무르면) | 사업자 낼 돈이 음수인 몫이나 더 낸 돈을 다음 청구서로 넘긴 기록 |
| `billing_payment` | `billing_payment_id`, `billing_statement_id`, `billing_profile_id`(낸 사업자), `method`(`bank_transfer`·`virtual_account`), `amount`, `currency`, `payer_name`, `received_on`, `external_payment_id`, `confirmed_by_principal_id`, `confirmed_at`, `canceled_at`, `canceled_by_principal_id` | `external_payment_id` 유일(웹훅 재전송 방어) |
| `billing_refund` | `billing_refund_id`, `workspace_id`, `billing_profile_id`, `billing_carry_id`(닫는 넘김 줄, unique), `amount`, `currency`, `sent_on`, `recorded_by_principal_id`, `recorded_at`, `canceled_at` | 실제로 계좌로 보낸 돈만. 사업자가 약정에서 빠졌거나 약정이 끝나 넘길 청구서가 없을 때. 돌려준 넘김은 닫혀 다음 초안이 쓰지 않는다 |
| `billing_tax_invoice` | `billing_tax_invoice_id`, `billing_statement_id`, `billing_profile_id`(받는 사업자), `kind`(`original`·`amendment`), `amends_tax_invoice_id`, `written_on`, `supply_amount`, `vat_amount`, `nts_approval_number`, `issuer`(`hometax_manual`·`popbill`), `exported_at`(운영자가 홈택스용 자료를 내려받은 시각, 있으면 무르기 금지), `external_key`, `status`, `recipient_company_name`·`recipient_ceo_name`·`recipient_address`·`recipient_business_type`·`recipient_business_item`·`recipient_email`(발행 때 사본, 수정은 원래 사본), `recorded_by_principal_id`, `recorded_at` | 한 청구서·한 사업자에 `original`은 하나. `amendment`는 원래 계산서마다 공급가액 −되돌린 합, 세액 = floor(수정 후 공급가액 × 10%) − 수정 전 세액. 순액은 0 아래로 가지 않는다 |

- 금액은 `numeric(18,0)` 원 단위 + `currency char(3)`이다. 낙찰 금액은 원천 `numeric(18,2)`를 그대로 옮긴다.
- 요율은 ratio(0.005)로 저장하고 화면에서 `0.5%`로 그린다. `드린 값`은 장부의 기초금액 대비 %(89.685) 그대로다. 둘을 percentage-point 타입과 섞지 않는다(AGENTS 15).
- 청구 행동의 기록은 이 표들 자체다(행을 지우지 않는다). `app.operator_event`는 알림 outbox라 여기에 쓰지 않는다.
- 이용권: 발급 사유 `contract`는 `account_pass_reason_known`과 `account_pass_event_reason_matches_kind`의 발급·연장 분기에, 해지 사유 `unpaid`는 그 check의 해지 분기에 같은 마이그레이션에서 더한다. `contract` 이용권의 기간은 살아 있거나 시작 예정인 약정의 [시작, 끝) 안에만 둔다(발급·연장·다시 열기 모두. 약정 끝을 정하거나 정정하면 같은 transaction에서 이용권 끝을 그 안으로 당긴다). 미납 해지는 이용권을 바로 끝내고 약정은 다음 달 첫날 끝낸다.
- 청구 줄이 판정에 쓴 약정 줄·약정 사업자 줄은 취소를 막는다(끝만 정한다). 낙찰 판정은 이용권을 읽지 않는다. 월 고정 줄만, 약정은 살아 있는데 그 달에 살아 있는 `contract` 이용권이 없으면 운영자 확인 줄로 보낸다. 계약 이용권 만료 30일 전 운영자 신호.
- 해지·약정 끝은 약정 끝·약정 사업자 끝·계약 이용권 끝을 한 transaction에서 쓰고 `billing_agreement_event`를 남긴다(입금 기록만 이용권과 묶지 않는다).
- `billing_charge`·`billing_carry`에서 쓴 뒤 바뀌는 열은 넷뿐이다(상태·승인번호처럼 원래 바뀌는 열을 가진 다른 표는 이 말의 범위 밖): `billing_charge.reversed_at`(되돌림 transaction에서만), `applied_to_statement_id`·`billing_carry.to_statement_id`(발행 때 적고 무를 때만 비움),
  `billing_carry.canceled_at`(나온 청구서를 무를 때만).

## 2. 청구 계산 (`billing-r1`, ADR 0095 결정 3~5)

공고 = 회차(`auction_attempt_id`)이고, 낙찰·마감·하한율은 계산 시각의 최신 개정본(ADR 0065)에서 읽는다.

1. **대상 낙찰:** 최신 개정본의 `award_decision`이 낙찰 × 같은 개정본 `auction_revision.floor_rate` = 90.000 × 낙찰 업체의 사업자번호가 마감 시각 또는 근거 장부 줄의 `first_served_at`에 그 계정의 살아 있는 약정 사업자(`billing_agreement_firm` → `billing_profile.business_number`) ×
   `award_decision` 상태 코드가 `billing-r1`의 낙찰 확정 목록(단위 0에서 정함) 안 ×
   (값 계산 대상 view와 같은 사업자번호→업체 대조, 등록 여부와 이용권은 보지 않음 — 등록 해지나 다른 계정으로 빠져나가지 않게) × 3의 장부 줄이 있음 ×
   (계정, 회차, 지금 낙찰 업체)에 `active` 제외 없음. 판정에 쓴 약정 사업자 줄의 약정이 그 줄의 요율·상한·방식을 정한다. 후보 줄이 둘 이상이면(다른 계정이든 같은
   계정의 다른 약정이든) 마감 시각에 살아 있는 줄이 우선, 장부 시각으로만 후보인 줄이 둘 이상이면 `review`.
2. **운영자 확인(`review` 메모 줄):** `deadline_at`·`floor_rate`가 빈 회차, 사업자번호 하나가 eaT 업체 둘에 대조됨, 제외된 회차의 낙찰 업체가 바뀜, 이미 청구한 회차인데 최신 개정본에 낙찰 행이
   없거나 마감·하한율이 비게 됨. 이 경우 청구 줄을 만들지도 되돌리지도 않는다.
3. **장부·드린 값:** 그 회차의 청구 계정 `app.bid_display_record` 줄 가운데 업체 = 낙찰 업체이거나, 그 계정의 다른 약정 사업자이거나, 빈 줄이고 `first_served_at` < 마감인 줄을 본다.
   청구 계정 줄은 없고 그 줄이 보인 시각에 같은 번호가 살아 있는 등록이던 다른 계정의 줄만 있으면 `review` 메모 줄(자동 청구도 값 없음도 아님).
   하나도 없으면 청구 줄을 만들지 않고 `no_value` 메모 줄(`청구하지 않음 · 값 없음`)로 두며, 발행 때 (회차, 업체)의 `billing_exclusion`(`no_value`, `active`)을 쓴다
   — 다음 달 초안에 다시 뜨지 않게. 운영자가 청구로 돌리면(`includeBillingAward`) 그 행을 `withdrawn`으로 바꾸거나(초안 단계면 `withdrawn` 행을 바로 남겨)
   값 없음 판정을 다시 하지 않는다. 있으면 그 가운데 가장 늦은 줄의 `first_base_relative_rate`·`method`를 `shown_rate`·`shown_method`에 옮긴다.

**청구서 M 초안** — 초안은 청구 줄·넘김을 쓰지 않는다. 다시 누르면 다시 계산되고, 버리면 `void`. 초안을 만드는 계정은 M에 약정이 걸린 계정 + 청구 줄이 아직 없는 대상 낙찰이 있는 계정 + 다시 판정이 달라진 청구 줄이 있는 계정 + 넘김이 남은 계정이다.
발행은 초안을 다시 계산하고, 그 결과의 digest가 운영자가 본 초안과 다르면 거절한다(본 것과 다른 청구서가 조용히 나가지 않게).

4. **새 청구:** 1을 만족하는데 되돌려지지 않은 `award` 청구 줄도 `active` 제외도 없는 회차 가운데 마감이 M+1월 1일 0시(KST) 전인 것(마감이 M보다 앞이면 비고 `N월 마감분`).
5. **되돌림:** 되돌려지지 않은 `award`·`fixed` 줄 가운데 지금 사실로 다시 판정한 (계정, 청구 사업자, 금액, 마감 시각, 판정 약정·약정 사업자 줄, 요율, 첫 달 무료 여부, 근거 장부 줄, 대상 여부 — 줄을 만든 입력 전부)가 다른 것 — 낙찰 업체가 바뀜(`winner_changed`),
   낙찰 금액이 바뀜(`amount_changed`), 마감이 바뀌어 달·약정이 달라짐(`deadline_changed`), 하한율이 90.000이 아니게 됨(`floor_changed`), `active` 제외가 생김
   (`excluded`), 그 달에 되돌림이 생겨 상한 자리가 났을 때 상한으로 깎인 같은 달 줄 전부(`cap_refilled`, 같은 순서로 다시 매김), `fixed_monthly_waive_zero`의 대상 낙찰 건수가 0과 1 이상 사이를 넘나듦(`count_changed`). 되돌림 줄(같은 금액 음수)을 두고, 4의 조건을 만족하면 새 줄을 다시 만든다(다른 계정이면 그 계정 초안에).
6. **수수료:** 되돌림을 먼저 적용한 뒤 새 줄을 (마감 시각, `auction_attempt_id`) 순으로 매긴다. 판정에 쓴 약정이 월 고정이면 `fee` = 0(`reduced_by` = `fixed`). 새 줄마다 `raw_fee` = 낙찰 금액 × 판정에 쓴 약정의 요율, 원 단위 버림. 마감이 그 계정의 `free_until` 전이면
   `fee` = 0(`reduced_by` = `free`). 그 밖에는 `fee` = max(0, min(`raw_fee`, 그 계정·그 마감 달 칸의 상한 − 되돌려지지 않은 `award` 줄 `fee` 합)). 칸의 상한은 그 칸의 첫 성과형 줄이 `cap_amount`로 굳힌다(마감 달에 그 계정에 걸린 성과형 약정 줄의 상한, 없으면 그 줄을 판정한 성과형 약정의 상한), 깎였으면 `reduced_by` = `cap`.
   되돌림 줄은 이 합에 넣지 않는다(원래 줄이 이미 빠졌으므로).
7. **고정:** `fixed_monthly`는 (약정, M)의 `fixed` 줄(약정만 보고 이용권은 읽지 않음, 해지는 약정 끝으로). 고정 달의 대상 낙찰도 6에서 0원 `award` 줄로 적는다(다시 뜨지 않게). `fixed_monthly_waive_zero`는 M의
   살아 있는 `award` 줄 건수(값 없음·제외는 세지 않음)를 `award_count`에 남기고 0건이면 0원. 받는 사업자는 `fixed_invoice_billing_profile_id`.
8. **되돌림을 어디서 빼나:** 되돌림의 수정 금액(공급가액 + 원래 계산서 기준 세액 차이, 11)은 원래 청구서의 그 사업자 몫을 아직 다 내지 않았으면 **원래 청구서의
   그 사업자 낼 돈에서 바로 뺀다**(`applied_to_statement_id` = 원래 청구서). 이미 다 낸 몫만 M으로 넘어온다(`applied_to_statement_id` = M).
9. **사업자 낼 돈:** 사업자마다 (M 새 줄 `fee` 합) + 세액 − (M에 넘어온 되돌림) − 넘어온 몫(`billing_carry.amount`, 고객 몫, 양수). 세액은 새 줄 합 × 10% 원 단위 버림.
   음수면 0원으로 두고 남는 금액은 발행할 때 `billing_carry`로 다음 청구서에 넘긴다(`to_statement_id`는 다음 발행 때). 합계 = 사업자 낼 돈의 합.

**발행** — 한 transaction.

10. 앞 달 초안이 남아 있으면 막는다(그 달을 먼저 발행하거나 버린다).
11. 4~9를 다시 계산해 청구 줄·넘김을 쓴다. 회차 부분 unique가 다른 계정 초안과 겹친 청구를 막는다(실패하면 발행을 거절한다. 다시 누른 계산에서는 그 회차가 (가)에서 빠지고, 옛 계정 줄이 되돌려진 뒤 다음 달 청구서로 간다).
12. 세금계산서: 사업자마다 M 새 줄 합으로 `original` 하나. 되돌림은 되돌린 원래 줄이 실린 청구서의 그 사업자 계산서에 `amendment`(음수)로 기록한다.
    수정 금액은 원래 계산서마다 공급가액 = −되돌린 줄 합, 세액 = floor(수정 후 공급가액 × 10%) − 수정 전 세액("수정 전" = 앞선 수정까지 반영한 누적 순액).
    원래 계산서 금액은 발행 때 정해지고, 그 뒤의 되돌림은 홈택스 기록 여부와 상관없이 늘 수정세금계산서로 간다. 청구서 머리의 공급가액·세액·합계도 발행 때 값이고,
    지금 낼 돈과 납부 상태는 파생값이다.
    공급시기(특히 앞 달 마감분을 M 월합계에 싣는 것)·수정 사유 코드는 세무사 확인 뒤 확정한다.
13. **납부:** 사업자마다 그 사업자 입금 합 ≥ 그 사업자 낼 돈(8에서 뺀 뒤)이면 완료, 모든 사업자가 완료면 청구서 `납부`. 더 낸 돈은 다음 청구서로 넘긴다.
    한 통장에서 한 번에 온 돈은 운영자가 사업자 낼 돈 순서대로 나눠 맞춘다.
14. **납기:** 청구 달 다음 달의 말일. 납기 다음 달 말일까지 그 청구서에 남은 낼 돈이 있는 사업장이 하나라도 있으면 운영자가 계정의 이용권을 해지한다(계정 단위).
15. **정산:** 사업자가 약정에서 빠지거나 계정의 약정이 끝나면, 되돌림·넘김이 남은 그 사업자 몫은 따로 청구서를 만들지 않고 다음 달 정기 초안에 든다
    (`billing_month` 하나에 `issued` 하나 규칙 그대로). 낼 돈이 음수로 끝나면 운영자가
    계좌로 보내고 `billing_refund`에 적는다.

같은 사실을 다시 읽으면 같은 줄이 나와야 한다. 고정 입력 시험(개정본 바뀜·같은 계정 안 업체 바뀜·다른 계정으로 바뀜·상한에 닿은 달의 늦은 낙찰·첫 달 무료와
상한 함께·포기 제외·업체 둘 세금계산서·되돌림 수정세금계산서·음수 낼 돈 넘김·앞 달 초안 남음·두 계정 동시 발행·마감 빈칸·하한율 빈칸·최신 개정본 낙찰 없음·
장부 업체 빈칸·나눠 낸 입금·약정 끝난 계정 정산)이 이를 지킨다.

## 3. 계약 operation (초안, `packages/contracts`가 권위)

| operationId | 누가 | 하는 일 |
|---|---|---|
| `getMyBillingSummary` | 고객 | 지금 약정 한 줄(요율·상한·첫 달 무료 끝), 이번 달 진행 중 대상 낙찰 줄과 예상 금액, 지난 청구서 목록(달·합계·상태) |
| `getMyBillingStatement` | 고객 | 청구서 한 장(이용권 없이도, 줄마다 공고 결과 요약 포함): 금액, 줄(운영자 메모 빼고 제외 줄은 `청구하지 않음`), 입금 계좌, 세금계산서 승인번호 |
| `upsertMyBillingProfile` | 고객 | 세금계산서 받는 정보(상호·대표자·주소·업태·종목·이메일). 그 번호가 지금 자기 계정의 살아 있는 약정 사업자일 때만(남의 계정이 덮어쓰지 못하게), 그 밖은 운영자 |
| `getOperatorBillingAgreement` · `createBillingAgreement` · `endBillingAgreement` · `cancelBillingAgreement` | 운영자 | 약정 보기·만들기(가격표 기본값과 약정 사업자. `contract`가 아닌 살아 있는 이용권과 겹치면 거절, 시작은 지금 이후, `free_until`은 그 계정에 약정 줄이 하나도 없을 때만이고 넣는 약정 사업자 번호가 다른 계정 약정에 든 적이 없을 때만(사업자를 더할 때도 같은 확인))·끝 정하기(지금 이후의 달 첫날만, 사업자 줄도 같은 끝으로 함께; 과거로는 사유를 적는 정정으로만)·약정 사업자 빼기(운영자만, 끝 규칙 같음)·청구 줄이 없는 줄 무르기(`FOR UPDATE`로 잠그고 확인). 반대로 ADR 0089의 `payment`·`pilot`·`free`·`correction` 발급·연장은 살아 있는 약정 기간과 겹치면 거절 |
| `createBillingStatementDrafts` | 운영자 | 지난달 청구서 초안을 만든다. 살아 있는 청구 줄 전부를 다시 판정하고, 대상은 약정이 걸린 계정 + 청구 줄이 아직 없는 대상 낙찰이 있는 계정 + 다시 판정이 달라진 줄이 있는 계정 + 넘김이 남은 계정. 다시 누르면 `draft`만 다시 계산 |
| `requestMyBillingExclusion` · `withdrawMyBillingExclusion` | 고객 | 그 회차의 살아 있는 청구 줄이나 초안 대상이 자기 계정일 때만(청구 전·청구 뒤 모두) `requested` 제외(사유 `forfeited`·`succeeded`·`observation_error`·`other`)를 남기기·`requested`일 때 되돌리기(화면 말 `청구 제외 요청`) |
| `createBillingExclusion` · `decideBillingExclusion` · `cancelBillingExclusion` | 운영자 | 회차 제외(사유 코드 필수)·고객 알림 받기/물리기·무르기. 다음 계산부터 모든 달에 적용 |
| `includeBillingAward` · `decideBillingReview` | 운영자 | `값 없음`으로 빠진 낙찰을 청구로 돌리기(사유 필수), 운영자 확인 줄을 청구하기/안 하기로 결정((계정, 회차, 업체)의 `review` 행). 청구하기는 두 경우 모두 청구 줄에 `included_by_principal_id`를 남기고 근거 장부 줄은 청구 계정 것만(없으면 비움). 마감이 빈 회차는 청구하기를 막는다 |
| `reverseBillingCharge` | 운영자 | 확인 줄을 보고 청구 줄 하나를 손으로 되돌리기(사유 필수, 같은 transaction에서 그 (계정, 회차, 업체)에 그 사유의 `active` 제외를 함께 씀 — 다음 초안이 다시 잡지 않게) |
| `recordBillingRefund` | 운영자 | 약정이 끝난 계정에 계좌로 보낸 돈 기록 |
| `issueBillingStatement` · `voidBillingStatement` | 운영자 | 발행(앞 달 초안이 남거나 약정이 걸린 앞 달(`billing-r1` 첫 청구 달부터)에 `issued` 청구서가 없으면 막음. 판정에 쓴 약정·약정 사업자 줄을 `FOR SHARE`. 공급가액 0원 사업자에게는 세금계산서를 내지 않음), 승인번호·`exported_at` 있는 세금계산서·입금 전이고 홈택스 미발행 확인을 받으면 무르기(아직 안 되돌린 청구 줄마다 `statement_voided` 되돌림 줄, 그 청구서 줄을 되돌린 즉시 되돌림은 그대로 닫힘, 다른 청구서에서 넘어온 되돌림·넘김만 받는 청구서를 비움, 나간 넘김 닫기, 승인 전 계산서 행 닫기, 상한 다시 매기기 없음) |
| `recordBillingPayment` · `cancelBillingPayment` | 운영자 | 사업장별 입금 맞추기(금액·입금자·입금일), 입금 무르기(계정 단위 잠금, 기간 제한 없음, 무른 사람·시각 기록. 넘김에 쓰인 입금, 또 그 입금 뒤 그 청구서의 되돌림이 다른 청구서로 넘어간 입금은 무르지 못함) |
| `recordBillingTaxInvoice` | 운영자 | 사업장별 홈택스 승인번호 기록(1단계), 수정세금계산서 포함 |
| `receivePaymentWebhook` | 포트원(2단계) | 서명 검증 → 포트원 API 재조회 → 금액 대조 → `billing_payment` 한 줄 |

- 고객 operation은 자기 계정만 읽는다. 이용권이 없는 계정도 자기 청구서는 본다(미납 고객이 금액을 봐야 낸다).
- 응답에 새 key를 더할 때는 opt-in query로 한다(옛 web과 섞이는 배포 순서, 2026-10 사고 기록).

## 4. 화면 (고객)

시안: <https://claude.ai/artifact/EopvM4sLwuxjpUho388jre> (판 A 내 계정 → 요금 · B 청구서 상세 · C 이용권 없음·만료 블록)

- **`내 계정 → 요금`** (`내 계정` 아래 쪽 링크 `사업장 · 요금`, 지금 쪽에 `aria-current="page"`. 탭 역할을 쓰지 않는다)
  - **맨 위 `낼 돈`**(납부 전 청구서가 있을 때만): 사업장마다 한 덩어리(`사업장 · 낼 돈 · 입금자명 · 상태`, 금액 복사·입금자명 복사 단추를 따로 — 은행 앱의 금액 칸과 받는 분 통장에 찍히는 이름 칸에 각각 붙이게). 그 아래 입금 계좌(복사 단추)·
    납기·청구서 링크. 합계는 이 칸에 두지 않는다(한 번에 보내지 않게). 납부 전 청구서가 둘 이상이면 청구서마다 묶어 보인다. 진행 중인 달은 이 아래로 내린다.
    상태 낱말: 사업장 덩어리에는 `납부 전` · `납기 지남`. `해지 예정 03-31 · 1월 미납`(납기 다음 달 말일)은 계정 단위라 사업장마다 붙이지 않고 그 청구서 묶음 머리에 하나만
    둔다(사업장 하나라도 남은 낼 돈이 있으면 계정 전체가 해지된다, §2-14). 청구서 상세 머리도 같은 상태 낱말을 쓴다.
    넘김이 남은 사업장은 자기 덩어리 안에 `다음 청구서에서 차감 · 11,000원`(그 사업장 다음 청구서에서만 빠진다 — 사업장끼리 빼지 않는다, 세금계산서가 사업장별이라).
    다른 사업장 덩어리의 낼 돈은 그대로이고, 한 통장에서 보낼 때도 사업장마다 낼 돈을 그대로 보낸다. 낼 돈이 0원인 사업장 덩어리는 복사 단추와 상태 칩 없이
    `0원`과 `다음 청구서에서 차감 · N원`만 보인다(0원 입금을 부르지 않게). 한 통장에서 한 번에 보낸 돈은 운영자가 사업장 낼 돈 순서대로 나눠 맞춘다.
  - 머리 줄: `요금` · `낙찰 금액의 0.5% · 사업장 모두 합쳐 한 달 최대 200,000원 · 부가세 별도` · 첫 달이면 `첫 달 무료 · 12-31까지` · `최소 기간 · 없음` · `해지 · 문의` · `문의 · [운영자 전화번호]` · `해지한 달 · 그달 낙찰까지 청구`.
    계약 이용권의 끝 날짜(12개월, 운영자 갱신)는 고객 화면에 보이지 않는다 — 영업 말 "최소 기간 없음"과 부딪치지 않게.
  - `N월 낙찰 · N+1월 청구 예정` 카드(예 `3월 낙찰 · 4월 청구 예정`): `낙찰 N건 · 낙찰 금액 합` · `청구 예정 · 부가세 포함`을 크게 하나, `부가세 별도`는 그 옆에 작게(상한·무료 반영, `낼 돈`보다 한 단계 작게) ·
    `확인 전` 줄이 있으면 그 옆에 값 하나를 더 둔다: `제외 요청 반영 시 · 부가세 별도 · 47,850원 · 부가세 포함 · 52,635원`(빼는 금액이 아니라 결과 값) ·
    줄 표(마감일·학교·공고·사업장·드린 값·낙찰 금액·수수료 · 줄 끝 `청구 제외 요청`). 약정 사업장의 낙찰이지만 청구 대상이 아닌 것도 0원 줄로 보인다
    (`청구하지 않음 · 하한율 88%`·`청구하지 않음 · 값 없음`) — 낙찰 건수가 eaT의 내 낙찰과 같게. 청구하지 않는 줄은 낙찰 금액에 취소선을 긋지 않고 수수료 칸에 `0원`.
    줄 끝 동작은 `청구 제외 요청`(덜 띄는 링크)이다. 누르면 확인 한 번(제목 `청구 제외 요청`, 줄 `2월 육류 구입 · 신성유통`, 사유 하나 고르기 `낙찰 포기`·`계약 승계`·`우리 낙찰 아님`·`기타`(기본 선택 없음,
    고르기 전에는 `요청`이 꺼짐, `기타`를 고르면 한 줄 입력 칸 `내용`), 단추 `요청`·`닫기`)을 거친다. 요청한 줄에는 `청구 제외 요청 · 확인 전`과 `되돌리기`가 붙고, 운영자가 받으면 `청구하지 않음 · 낙찰 포기`(고른 사유)가 되고, 받지 않으면 `청구 제외 요청 · 거절`이 남는다(칩이 말없이 사라지지 않게).
  - `청구서` 표: 달 · 청구 낙찰 건수(상세 머리의 `청구 M건`과 같은 정의, 늦게 온 낙찰 포함) · 남은 낼 돈(사업장 낼 돈의 합에서 입금·되돌림을 뺀 값, 합계가 아니라) · 납기 · 상태(`납부 전`·`납기 지남`·`납부`·`무름`·`첫 달 무료`). 줄을 누르면 상세.
- **`사업장` 쪽**: 등록 사업장 줄마다 `요금 · 약정` 또는 `요금 · 약정 없음`. 사업장 값은 계정의 값 받는 사업장 하나만 받고(ADR 0093), 계약 이용권 계정에서는 그 사업장이 약정 사업장일 때만 나온다(ADR 0095 결정 6). 약정 없는 사업장은 입력 단추 대신 `문의 · [운영자 전화번호]`.
  약정 사업장만 세금계산서 정보(상호·대표자·주소·업태·종목·받는 이메일) 칸을 고칠 수 있다(`upsertMyBillingProfile`).
  약정 사업자로 넣을 때 운영자가 이 정보를 함께 받아 채운다(빈 칸이 있으면 `createBillingAgreement`가 거절하고, 발행도 막는다). 세금계산서 행은 발행 때 만들어지고, 운영자가 승인번호를
  적기 전까지 사업장 표의 승인번호 칸은 `세금계산서 · 발행 중 · 03-10까지`(발행 기한 다음 달 10일).
- **청구서 상세**
  - 머리 금액: `낼 돈 합`(사업장별 낼 돈의 합) · 납기 두 값만. 공급가액·부가세·되돌림·넘김은 사업장 표와 사업장 계산 묶음에만 둔다(부호가 섞여 합이 안 맞아 보이지 않게).
  - **사업장별 표(입금 묶음)**: 사업장 · 공급가액 · 부가세 · 되돌림(있는 달만 열이 생긴다) · 낼 돈 · 입금자명 · 세금계산서 발행일 · 승인번호(되돌림이 있는 사업장은 그 아래 `수정 · 5월 청구서 · 승인번호`). 그 위에 입금 계좌(복사 단추).
    입금자명은 그 사업장 상호다. 되돌림은 그 사업장 안에서만 빼고 사업장끼리 섞지 않는다. 낼 돈이 0 아래면 `0원 · 다음 청구서에서 차감 N원`. 이번 청구서에서 앞의 몫을 뺐으면 계산 묶음에 `넘어온 몫 −N원`(두 말을 섞지 않는다).
  - 머리: `낙찰 N건 · 청구 M건`(청구 M건 = 청구 줄이 있는 낙찰, 무료·상한으로 0원이 된 줄 포함, `청구하지 않음` 줄은 빼고), 늦게 온 낙찰이 있으면 그 건수도 낙찰 건수에 든다. 되돌림이 있으면 `· 되돌림 K건`.
  - 줄 표: 마감일 · 학교 · 공고 · 사업장 · **드린 값**(§2-3, 기초금액 대비 %. 장부에 없으면 `—`) · 낙찰 금액 · 수수료(되돌림 줄은 `−45,000원 · 부가세 포함 −49,500원`, 확인 중 줄은 `—`) · 비고.
    **줄을 펼치면 그 공고의 결과 요약**(하한선 · 넣은 값 · 드린 값 · 2등 업체 · 2등 값 — 낙찰한 줄이라 1등은 내 사업장이므로 2등을 보인다)이 보인다. 이용권이 없으면 요약은 넣은 값 · 드린 값만 보인다(하한선·2등은 결과 자료라 ADR 0089 결정 7의 문 안쪽).
    이용권이 있으면 요약 아래 `결과` 쪽 공고 상세 링크를 둔다. 청구 규칙은 넣은 값을 보지 않지만, "원래 딸 공고였나"를 사장님이 스스로 따질 길은 연다.
    발행된 청구서의 줄에도 줄 끝 `청구 제외 요청`이 있다(같은 확인 창). 받아들여지면 그 줄이 되돌림이 된다(§2-5·8).
    비고 낱말: `청구하지 않음 · 낙찰 포기` · `청구하지 않음 · 계약 승계` · `청구하지 않음 · 우리 낙찰 아님` · `청구하지 않음 · 값 없음` · `청구하지 않음`(기타). 상한으로 깎인 줄은 비고 `한 달 최대`. 운영자 메모 원문은 보이지 않는다.
  - **계산은 사업장마다 한 묶음**: `사업장 · 낙찰 금액 합` → `× 0.5%` → `첫 달 무료 −N원`(있을 때) → `한 달 최대 −N원`(상한에 닿아 깎인 그 사업장 줄의 합. 청구서 머리에 `한 달 최대 · 사업장 합 200,000원`을 한 번) →
    그 사업장 공급가액 → `부가세` → `되돌림 · N월 청구서 −N원`(세액 차이 포함, 있을 때, 누르면 원래 청구서) → `넘어온 몫 −N원`(있을 때) → 그 사업장 낼 돈. 입금 표의 사업장 이름을 누르면 그 묶음으로 간다.
  - 늦게 확인된 지난 달 낙찰은 이번 청구서의 보통 낙찰 줄이고, 마감일이 지난 달이며 비고가 `N월 마감분`이다(늦은 것이 우리 확인이라 사장님 낙찰이 늦은 것처럼 읽히지 않게). 금액은 그 달 상한 안에서 매긴다.
  - `되돌림` 줄은 원래 청구서 달과 이유 낱말을 붙인다: `12월 청구 되돌림 · 낙찰 포기` · `· 낙찰 바뀜` · `· 금액 바뀜`. 누르면 원래 청구서로 간다.
- **`이용권 없음`**: `요금`(`낙찰 금액의 0.5% · 사업장 모두 합쳐 한 달 최대 200,000원 · 부가세 별도 · 첫 달 무료`)·`문의` 두 줄(PDR-0016 결정 8).
  **`이용권 만료`**: `만료일`(기간이 끝남) 또는 `해지일`(미납 해지) · 요금(`첫 달 무료`를 뺀 꼴) · 해지일 옆에 해지 기준 청구서(`1월 청구서 미납`) · 납부 전 청구서 전부를 청구서마다 묶어(달·납기·상태 칩 `납기 지남`/`납부 전`·사업장별 낼 돈·입금자명, 누르면 상세) — 사업장별로 두 달을
  합치지 않는다(한 번에 보낸 돈을 달마다 나누는 일이 안 생기게) · 이미 마감했지만 아직 청구서가 없는 달이 있으면 `남은 청구 · 3월 · 청구 예정 N원` · 입금 계좌(복사) · 문의 · `다시 열기 · 문의`(다 내면 운영자가 이용권을 다시 연다).
  이용권이 없는 계정의 사이트는 `내 계정`만 열린다(ADR 0089 결정 7). 그 틀 안의 블록이다.
- 글 규칙: 라벨+값만, 금액은 원 단위 쉼표, 날짜는 `12-31`(올해 아니면 연도), 날짜·금액 칸은 고정폭 숫자.
- **상태 사전에 더할 말**(구현 단위 4와 같은 변경에서 [`state-words.md`](../state-words.md)·`packages/state-words`에 넣는다):
  `bill.unpaid` 납부 전 · `bill.paid` 납부 · `bill.void` 무름 · `bill.first-month` 첫 달 무료 · `bill.line-excluded` 청구하지 않음(+ 이유 낱말: 낙찰 포기·계약 승계·우리 낙찰 아님·값 없음·하한율 88%·기타) · `bill.line-review` 확인 중(운영자 확인 줄, 수수료 칸 `—`) ·
  `bill.line-late` N월 마감분 · `bill.reversal` 되돌림 · `bill.carry-in` 넘어온 몫 · `bill.carry-out` 다음 청구서에서 차감 · `bill.line-capped` 한 달 최대 · `bill.forfeit-requested` 청구 제외 요청 · 확인 전 · `bill.forfeit-rejected` 청구 제외 요청 · 거절 · `bill.tax-invoice-pending` 세금계산서 · 발행 중 · MM-DD까지 · `bill.overdue` 납기 지남 · `bill.termination-scheduled` 해지 예정 MM-DD · N월 미납 · `billing-profile.missing` 세금계산서 정보 · 입력 전. `value.pass-waiting`의 꼴을 `요금`·`문의`로 바꾸고 "금액은 적지 않는다"(§3 105행)를
  "청구 금액은 청구서에만 적는다"로 고친다.

운영자 화면은 #558이 소유한다. 필요한 동작: 고객 줄의 약정·청구 상태(`납부 전 N일`), 지난달 청구서 만들기, 초안 줄 훑기·제외·청구 제외 요청 받기·값 없음 줄 확인, `review` 줄 처리, 발행,
사업자별 입금 맞추기, 돌려준 돈 기록, 사업자별 승인번호 기록.

## 5. 구현 단위와 순서 (새 기능 멈춤이 풀린 뒤)

| 순서 | 단위 | 끝 조건 | 먼저 필요한 것 |
|---|---|---|---|
| 0-1 | **값 장부 보강과 약정 밖 등록 신호**: 계약 이용권 계정에 약정 밖 등록이 생기면, 또 그 계정이 값을 본 회차를 약정 밖 업체의 투찰 금액을 기초금액 대비 %로 바꾼 값이 그 계정에 보인 값 가운데 하나와 허용 폭 안이면(폭은 이 단위에서 과거 자료로 거짓 신호 비율을 재고 정한다, 자리표시 ±0.05%p)(`약정 밖 낙찰`) 운영자 신호(업체가 빈 계정 단위 값은 화면으로 못 막으므로). 값을 받은 사업장(ADR 0093의 값 받는 사업장)마다 줄을 남긴다(확장 사이드 패널 경로 포함), 학습 줄의 업체를 학습 지정 업체가 아닌 받은 사업장으로, 쓰기 실패는 삼키지 않고 운영 신호로. 아울러 `contract` 이용권 계정은 값 받는 사업장이 약정 사업자일 때만 사업장 값을 내는 범위 | 확장으로만 값을 본 낙찰에 받는 사업장 줄이 남는 시험, 받는 사업장이 약정 밖이면 값이 안 나가고 신호가 나는 시험 | ADR 0095·0093 Accepted |
| 0 | 조사: 낙찰 포기·승계가 원천(`award_decision` 개정·상태 코드, `docs/audit-source`)에 보이는지, 낙찰 확정 상태 코드 목록, 낙찰 뒤 낙찰 행이 없는 최신 개정본이 몇 건인지(있으면 "낙찰 행이 있는 최신 개정본"에서 읽는 안) | 판정 문서 한 장, 보이면 §2-1의 제외를 자동으로 바꾸는 안 | — |
| 1 | 표 열둘 + 이용권 사유 check + 마이그레이션 + `domain-and-data.md`·`c4.md` | 통합 시험이 겹침 제약·유일 제약을 지킨다 | ADR 0095 Accepted |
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
