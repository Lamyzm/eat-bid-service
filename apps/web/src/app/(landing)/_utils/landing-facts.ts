/**
 * @module 책임: 랜딩 여는 칸의 "전국 급식 공고 N만 건을 학습한 AI" 숫자와 그 출처를 한 곳에 둔다(#1099).
 *
 * 출처: 운영 DB 읽기 전용 조회(2026-12-18, `default_transaction_read_only=on`). `mart.org_round_summary`에서 격리 아닌 회차 가운데
 * `core.award_decision`이 있는 서로 다른 `auction_attempt_id` 수 = 252,932건. 기간은 개찰 2025-03-01~2026-10-31(KST)로, 지금 쓰는 학습
 * 모델(K2, 동결 `k2-2026-12.json`)의 학습 달 2025-06~2026-10과 그 앞 기억 석 달을 합친 범위다. 모델 메타의 지난 회차 수(282,436)는
 * 하한 88% 등 더 넓은 범위라 더 크다 — 랜딩은 작은 쪽을 내림해 쓴다. 모델을 다시 학습하면 이 숫자를 다시 센다.
 */
export const LEARNED_NOTICES_MAN = '25';
