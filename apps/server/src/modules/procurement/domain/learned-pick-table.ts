/**
 * @module 책임: 학습 맞춤(K2)의 서버 상수 — 값을 쓰는 하한율, 입력 열 목록, 봉인된 확인 달 성적표 — 를 선언형 표로 소유한다(ADR 0076).
 *
 * 손으로 고치지 않는다. 확인 달 성적은 연구 실험실의 사전 등록 채점(2026-05~11, `stage4-confirm/REPORT.txt`)을 옮긴 것이고, 바꾸는 일은
 * 연구의 새 봉인 채점과 새 결정으로만 한다(ADR 0076 결정 11). 입력 열 목록은 dataplane 특징 코드와 같은 목록이어야 하므로 저장소에
 * 하나로 둔 `tools/learned-pick/observable-inputs.json`과 테스트가 대조한다.
 */

/** 학습 맞춤이 값을 내는 하한율이다. 88%와 그 밖의 하한율은 지금 규칙 그대로다(ADR 0076 결정 1). */
export const LEARNED_PICK_FLOOR_RATE = "90.000";

/**
 * 값이 유효한지 볼 때 견주는 대상 공고의 입력 열이다(연구 `OBSERVABLE`에서 공고 번호를 뺀 것). 개정본 번호는 보지 않는다 — 상세를
 * 다시 받을 때마다 개정본이 생겨 번호로 비교하면 저녁 값이 대부분 무효가 된다(ADR 0076 결정 6).
 */
export const LEARNED_PICK_OBSERVABLE_INPUTS = [
  "floor_rate",
  "base_amount",
  "announced_kst",
  "deadline_kst",
  "opened_kst",
  "purchaser_organization_id",
  "eligibility_area",
  "location_sido",
  "location_sigungu",
  "award_method",
  "planned_price_method",
  "solo_bid_method",
  "item",
  "main_item_restriction",
  "certification_kind",
  "announcement_change_kind",
  "has_category_label",
] as const;

export type LearnedPickObservableInput = (typeof LEARNED_PICK_OBSERVABLE_INPUTS)[number];

export interface LearnedPickEvidence {
  readonly scope: "national" | "gimhae";
  readonly expectedWinsRatioToB0: string;
  readonly expectedWinsRatioLower: string;
  readonly expectedWinsRatioUpper: string;
  readonly replayWins: number;
  readonly replayWinsB0: number;
  readonly realizedOverExpected: string;
  readonly realizedOverExpectedB0: string;
}

/**
 * 봉인된 확인 달 성적이다. 김해 재생은 7달 중 6달에서 학습 맞춤이 B0보다 적었고 원인은 확정되지 않았다 — 그 사실을 근거표에 그대로
 * 싣는다(ADR 0076 결과). 보정 상태는 실현 ÷ 고를 때 기대(전국 0.842, 김해 0.804)다.
 */
export const LEARNED_PICK_CONFIRMATION = {
  fromMonth: "2026-05",
  throughMonth: "2026-11",
  evidence: [
    {
      scope: "national",
      expectedWinsRatioToB0: "1.0656",
      expectedWinsRatioLower: "1.0617",
      expectedWinsRatioUpper: "1.0696",
      replayWins: 88139,
      replayWinsB0: 81597,
      realizedOverExpected: "0.842",
      realizedOverExpectedB0: "0.839",
    },
    {
      scope: "gimhae",
      expectedWinsRatioToB0: "1.0493",
      expectedWinsRatioLower: "1.0225",
      expectedWinsRatioUpper: "1.0776",
      replayWins: 912,
      replayWinsB0: 1090,
      realizedOverExpected: "0.804",
      realizedOverExpectedB0: "0.778",
    },
  ],
} as const satisfies {
  readonly fromMonth: string;
  readonly throughMonth: string;
  readonly evidence: readonly LearnedPickEvidence[];
};

/**
 * 화면 장부와 응답의 판이다. 저장된 weights 바이트의 sha256(`model_sha256`) 앞 12자리다(ADR 0076 결정 9). 연구 동결본과 운영
 * 학습본이 같은 규칙이다 — 연구 동결 파일의 sha(`research_freeze_sha256`)로 바꾸면 같은 가중치가 학습 주체에 따라 다른 판이 된다.
 */
export function learnedPickVersion(modelSha256: string): string {
  return modelSha256.slice(0, 12);
}
