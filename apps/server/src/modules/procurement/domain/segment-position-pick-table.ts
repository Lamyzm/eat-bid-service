/**
 * @module 책임: 값 모델 V6(묶음별 B0)의 방법 상수(기초금액 대역·예상 참여 수 대역 경계, 두 단계 축소 세기, 참여 수 무리 문턱)와
 * 실험실 동결본 지문을 선언형 표로 소유한다.
 *
 * 손으로 고치지 않는다. 값은 실험실 `lab/forward/2026-12/methods/V6/methods_segment.py`의 `make_nested_method('base', 'expected_n',
 * 30, 30)`과 `shelf/features.py`의 대역 경계를 그대로 옮긴 것이고, 바꾸면 실험실 성적(장부 V6 줄)이 이 계산의 근거가 되지 못한다.
 * 창 길이·최소 공고 수·후보 격자·하한율은 B0 표(`market-position-pick-table.ts`)를 그대로 쓴다 — V6는 B0와 같은 자기 공고 창이다.
 */
export interface SegmentPositionPickMethod {
  /** 값 모델 장부의 id다. */
  readonly modelId: "V6";
  readonly version: string;
  /** 실험실 동결본 code_hash다. 대조 시험 fixture가 같은 지문에서 뽑혔는지 확인하는 데 쓴다. */
  readonly labCodeHash: string;
  /** 기초금액 대역 경계(원)다. 경계 값은 위 대역에 든다(numpy digitize, right=False). */
  readonly baseAmountEdgesWon: readonly bigint[];
  /** 예상 참여 수 대역 경계(곳)다. 경계 값은 위 대역에 든다. */
  readonly expectedParticipantEdges: readonly number[];
  /** 기초금액 대역 곡선을 업체 전체 평균 곡선 쪽으로 당기는 세기(가상 공고 수)다. */
  readonly outerShrinkage: number;
  /** 칸(기초금액 × 참여 수) 곡선을 그 기초금액 대역 평균 곡선 쪽으로 당기는 세기다. */
  readonly innerShrinkage: number;
  /** 기관·참가제한지역·공고지역 무리 평균을 예상 참여 수로 쓰는 최소 공고 수다. 모자라면 다음 무리로 내려간다. */
  readonly participationMinimumRounds: number;
}

export const SEGMENT_POSITION_PICK = {
  modelId: "V6",
  version: "2026-12-05",
  labCodeHash: "203321d8d98053f8",
  baseAmountEdgesWon: [2_000_000n, 3_000_000n, 5_000_000n, 10_000_000n, 20_000_000n],
  expectedParticipantEdges: [5, 15, 30, 60, 100],
  outerShrinkage: 30,
  innerShrinkage: 30,
  participationMinimumRounds: 5,
} as const satisfies SegmentPositionPickMethod;
