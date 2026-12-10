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
| `billing_agreement` | `billing_agreement_id`, `workspace_id`, `plan_kind`(`performance`·`fixed_monthly`·`fixed_monthly_waive_zero`), `fee_ratio`(numeric, 비율), `monthly_cap_amount`, `fixed_monthly_amount`, `fixed_invoice_supplier_party_id`(월 고정 세금계산서 받는 업체), `currency`, `free_until`, `starts_at`, `ends_at`, `created_by_principal_id`, `created_at`, `memo`, `canceled_at`, `canceled_by_principal_id` | 방식별 필수 열 check. `free_until`은 계정의 첫 성과형 줄에만. 첫 성과형 줄의 시작 말고는 시작·끝이 KST 달의 첫날 0시(한 달에 한 줄). 살아 있는 줄끼리 기간 겹침 금지(`btree_gist` 부분 exclusion, `--custom` 마이그레이션). 발행된 달에 걸린 줄은 취소·기간 변경 금지(서버가 막고 시험이 지킨다) |
| `billing_exclusion` | `billing_exclusion_id`, `auction_attempt_id`, `reason_code`(`forfeited`·`succeeded`·`observation_error`·`no_value`·`other`), `status`(`requested`·`active`·`rejected`), `requested_by_principal_id`, `operator_note`, `created_by_principal_id`, `created_at`, `decided_by_principal_id`, `decided_at`, `canceled_at`, `canceled_by_principal_id` | 한 회차에 살아 있는 줄 하나(부분 unique). `active`만 계산에 들어간다 |
| `billing_profile` | `supplier_party_id`(PK), `company_name`, `ceo_name`, `address`, `business_type`, `business_item`, `invoice_email`, `updated_at`, `updated_by_principal_id` | 세금계산서 받는 쪽 정보는 업체마다 한 벌 |
| `billing_statement` | `billing_statement_id`, `workspace_id`, `billing_month`(KST 달의 첫날, date), `billing_agreement_id`(그 달 약정 줄, 약정 없는 정산 초안이면 null), `calc_version`(`billing-r1`), `computed_at`, `max_auction_revision_id`(참고), `supply_amount`, `vat_amount`, `total_amount`, `currency`, `status`(`draft`·`issued`·`void`), `issued_at`, `issued_by_principal_id`, `due_on`, `voided_at`, `void_reason` | 한 계정·한 달에 `issued`는 하나(부분 unique). `issued` 뒤 금액 열은 바뀌지 않는다. 세금계산서나 입금이 붙은 청구서는 `void` 금지 |
| `billing_statement_line` | `billing_statement_line_id`, `billing_statement_id`, `line_kind`(`fixed`·`award`·`exclusion`·`elsewhere`·`waiver`·`cap`·`review`), `amount`(부호 있음), `auction_attempt_id`, `award_decision_id`, `supplier_party_id`, `awarded_amount`, `bid_deadline_at`, `account_pass_id`, `registered_business_id`, `business_number_link_id`, `ledger_missing`(boolean), `shown_rate`(드린 값, 기초금액 대비 %, `numeric(8,4)`), `shown_method`, `billing_exclusion_id`, `reason_code`, `operator_note` | 그달 계산의 근거 줄. `review`는 운영자 확인 줄(금액 0). `elsewhere`는 다른 계정 청구(금액 0) |
| `billing_share` | `billing_share_id`, `billing_statement_id`, `for_month`, `supplier_party_id`, `share_kind`(`own`·`correction`), `supply_amount`, `vat_amount` | 청구서의 공급가액·세액 = 몫 줄의 합. "이미 청구한 (P, 업체)" = 발행된 청구서들의 `for_month` = P · 그 업체 몫 줄 합 |
| `billing_month_close` | `workspace_id`, `billing_month`, `closed_by_principal_id`, `closed_at` | PK(계정, 달). 닫은 달은 고침 대상이 아니다 |
| `billing_payment` | `billing_payment_id`, `billing_statement_id`, `supplier_party_id`(낸 업체), `method`(`bank_transfer`·`virtual_account`), `amount`, `currency`, `payer_name`, `received_on`, `external_payment_id`, `confirmed_by_principal_id`, `confirmed_at`, `canceled_at`, `canceled_by_principal_id` | `external_payment_id` 유일(웹훅 재전송 방어) |
| `billing_refund` | `billing_refund_id`, `billing_statement_id`, `supplier_party_id`, `cause`(`negative_correction`·`overpayment`), `amount`, `currency`, `paid_on`, `recorded_by_principal_id`, `recorded_at`, `canceled_at` | 입금 줄과 따로 둬 납부 판정에 섞지 않는다 |
| `billing_tax_invoice` | `billing_tax_invoice_id`, `billing_statement_id`, `supplier_party_id`(받는 업체), `kind`(`original`·`amendment`), `amends_tax_invoice_id`, `written_on`, `supply_amount`, `vat_amount`, `nts_approval_number`, `issuer`(`hometax_manual`·`popbill`), `external_key`, `status`, `recorded_by_principal_id`, `recorded_at` | 한 청구서·한 업체에 `original`은 하나 |

- 금액은 `numeric(18,0)` 원 단위 + `currency char(3)`이다. 낙찰 금액은 원천 `numeric(18,2)`를 그대로 옮긴다.
- 요율은 ratio(0.005)로 저장하고 화면에서 `0.5%`로 그린다. `드린 값`은 장부의 기초금액 대비 %(89.685) 그대로다. 둘을 percentage-point 타입과 섞지 않는다(AGENTS 15).
- 청구 행동의 기록은 이 표들 자체다(행을 지우지 않고 상태·시각 열로 남긴다). `app.operator_event`는 알림 outbox라 여기에 쓰지 않는다.
- 이용권: 발급 사유 `contract`, 해지 사유 `unpaid`를 `app.account_pass`·`app.account_pass_event`의 check에 같은 마이그레이션에서 더한다.
- 청구 계정 연결은 새 표를 두지 않고 `app.business_number_link`(ADR 0089 결정 3)를 읽는다.

## 2. 청구서 계산 (`billing-r1`, ADR 0095 결정 3~5)

공고 = 회차(`auction_attempt_id`)이고, 낙찰·마감은 계산 시각의 최신 개정본(ADR 0065)에서 읽는다.

**달 계산 `fee(계정, P)`** — 어느 달 P든 같은 함수다.

1. **대상 낙찰:** 최신 개정본의 `award_decision`이 낙찰 × 그 개정본의 `deadline_at`이 P(KST) 안 × 하한율 90% 공고 × 낙찰 업체가 마감 시각에 그 계정에
   등록돼 있었음(`registered_at ≤ 마감 < revoked_at`, 값 계산 대상 view와 같은 사업자번호→업체 대조) × 마감 시각이 취소되지 않은 이용권 줄 기간 안 ×
   P에 약정 줄이 걸려 있음.
2. **운영자 확인(`review` 줄, 청구도 감액도 하지 않음):** `deadline_at`이 빈 회차 · 앞 청구서에 들어갔는데 최신 개정본에 낙찰 행이 없는 회차 ·
   사업자번호 하나가 eaT 업체 둘에 대조됨 · 후보 계정이 둘 이상인데 `business_number_link`가 없거나 연결 계정이 그 마감에 후보가 아님.
3. **청구 계정:** 1을 만족하는 계정이 하나면 그 계정, 둘 이상이면 계산 시각에 살아 있는 `business_number_link`의 계정. 다른 후보 계정에는 `elsewhere` 0원 줄.
4. **제외:** `active` 제외가 있는 회차는 `exclusion` 줄(같은 금액 음수)로 둔다. `requested`는 줄에 `포기 알림 · 확인 전`만 붙이고 금액은 그대로다.
5. **장부 신호·드린 값:** 그 회차·그 계정의 `app.bid_display_record` 줄 가운데 업체 = 낙찰 업체인 줄, 없으면 업체가 빈 줄을 본다. 하나도 없으면
   `ledger_missing`을 켠다(대상에서 빼지 않음). 있으면 `last_served_at`이 마감 전인 줄 가운데 가장 늦은 줄의 `first_base_relative_rate`·`method`를
   `shown_rate`·`shown_method`에 옮긴다.
6. **수수료:** 청구 대상 낙찰 합 × P의 요율을 원 단위로 한 번 버린다. 첫 달 무료 기간(`free_until` 전 마감)인 낙찰 몫을 `waiver` 줄로 빼고,
   남은 금액이 P의 상한을 넘으면 넘는 몫을 `cap` 줄로 뺀다.
7. **고정:** `fixed_monthly`는 `fixed` 한 줄. `fixed_monthly_waive_zero`는 1의 대상 낙찰이 0건이면 `waiver` 줄로 0원.
8. **업체 몫:** 6의 금액을 업체마다 나눈다. 업체 몫 = 금액 × 그 업체 낙찰 금액 ÷ P의 낙찰 금액 합(원 단위 버림), 남은 원은 낙찰 금액이 가장 큰 업체
   (같으면 `supplier_party_id`가 작은 업체). 업체 세액 = 업체 몫 × 10%(원 단위 버림). 월 고정은 `fixed_invoice_supplier_party_id` 하나가 전액.

**청구서 M 초안** — 초안은 계산만 하고 아무것도 확정하지 않는다.

9. **자기 몫:** `fee(계정, M)`의 줄과 업체 몫을 `own` 몫 줄로.
10. **고침:** 닫지 않은 모든 달 P(< M)와 업체마다 `fee_now(P, 업체) − 이미 청구한 (P, 업체)`를 공급가액·세액 따로 구해, 0이 아니면 `correction` 몫 줄
    (`for_month` = P)로 둔다. 바뀐 회차 목록을 함께 보여 준다. P에 아직 발행된 청구서가 없고 P를 무를 수 있으면(세금계산서·입금 없음) 고침 대신 P를 다시 만들도록 띄운다.
11. **업체 낼 돈:** 업체마다 자기 몫 + 고침 몫(공급가액 + 세액). 0 아래면 0으로 두고, 발행할 때 남는 금액을 `billing_refund`(`negative_correction`)로 기록한다.
    합계 = 업체 낼 돈의 합.
12. **발행할 때 확정:** 몫 줄을 저장하고, 음수 고침이 있는 (P, 업체)에 P 세금계산서가 나갔으면 마이너스 수정세금계산서 기록을 만든다. 세금계산서는 업체마다
    하나(그 업체 몫 줄 합). 공급시기·수정 사유 코드·나눔은 세무사 확인 뒤 확정한다.
13. **납부:** 업체마다 그 업체 입금 합 ≥ 그 업체 낼 돈이면 그 업체 완료, 모든 업체가 완료면 청구서 `납부`. 더 낸 돈은 `billing_refund`(`overpayment`).
    원래 달 P를 아직 안 냈어도 P는 그대로 낸다(줄어든 몫은 M에서 빠진다).
14. **납기:** 청구 달 다음 달의 말일.
15. **정산 초안:** 초안 만들기는 "M에 약정이 걸린 계정 + 닫지 않은 달이 있는 계정"을 돈다. 약정이 끝난 계정은 고침만 있는 청구서가 된다.

같은 사실을 다시 읽으면 같은 몫이 나와야 한다. 고정 입력 시험(개정본 바뀜·같은 계정 안 업체 바뀜·다른 계정으로 바뀜·상한에 닿은 달의 늦은 확인·
포기 제외 뒤 개정본 바뀜·연속 두 달 고침(앞 달 고침이 두 번 세이지 않음)·이번 달 낙찰 0건에 고침만·업체 몫 원 단위 나머지·첫 달 무료·후보 계정 둘(연결 있음/없음/
연결 계정이 후보 아님)·마감 빈칸·최신 개정본 낙찰 없음·장부 업체 빈칸·음수 몫 → 돌려줄 돈·나눠 낸 입금·약정 끝난 계정 정산)이 이를 지킨다.

## 3. 계약 operation (초안, `packages/contracts`가 권위)

| operationId | 누가 | 하는 일 |
|---|---|---|
| `getMyBillingSummary` | 고객 | 지금 약정 한 줄(요율·상한·첫 달 무료 끝), 이번 달 진행 중 대상 낙찰 줄과 예상 금액, 지난 청구서 목록(달·합계·상태) |
| `getMyBillingStatement` | 고객 | 청구서 한 장: 금액, 줄(운영자 메모 빼고 제외 줄은 `청구하지 않음`), 입금 계좌, 세금계산서 승인번호 |
| `upsertMyBillingProfile` | 고객 | 자기 계정에 등록된 업체마다 세금계산서 받는 정보(상호·대표자·주소·업태·종목·이메일) |
| `getOperatorBillingAgreement` · `createBillingAgreement` · `cancelBillingAgreement` | 운영자 | 약정 보기·만들기(가격표 기본값 채움)·오늘 만든 줄 무르기 |
| `createBillingStatementDrafts` | 운영자 | 지난달 청구서 초안을 만든다(약정이 걸린 계정 + 닫지 않은 달이 있는 계정). 다시 누르면 `draft`만 다시 계산 |
| `reportMyForfeitedAward` | 고객 | 자기 계정 낙찰 회차에 `requested` 제외(사유 `forfeited`)를 남긴다 |
| `createBillingExclusion` · `decideBillingExclusion` · `cancelBillingExclusion` | 운영자 | 회차 제외(사유 코드 필수)·고객 알림 받기/물리기·무르기. 다음 계산부터 모든 달에 적용 |
| `closeBillingMonth` | 운영자 | 계정의 달 닫기(그 뒤 고침 대상 아님) |
| `recordBillingRefund` | 운영자 | 돌려준 돈 기록(음수 고침·더 낸 돈) |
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
  - 금액 묶음: 공급가액 · 부가세 · 합계 · 납기 · 돌려줄 돈(있을 때).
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
  `bill.unpaid` 납부 전 · `bill.paid` 납부 · `bill.void` 무름 · `bill.first-month` 첫 달 무료 · `bill.line-excluded` 청구하지 않음(+ 이유 낱말 여섯) ·
  `bill.correction` 지난 달 고침 · `bill.refund` 돌려줄 돈 · `bill.forfeit-requested` 포기 알림 · 확인 전. `value.pass-waiting`의 꼴을 `요금`·`문의`로 바꾸고 "금액은 적지 않는다"(§3 105행)를
  "청구 금액은 청구서에만 적는다"로 고친다.

운영자 화면은 #558이 소유한다. 필요한 동작: 고객 줄의 약정·청구 상태(`납부 전 N일`), 지난달 청구서 만들기, 초안 줄 훑기·제외·포기 알림 받기, `review` 줄 처리, 발행,
업체별 입금 맞추기, 돌려준 돈 기록, 업체별 승인번호 기록, 달 닫기.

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
