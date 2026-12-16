/**
 * @module 책임: 업체 하나의 값 모델 재료(이번 달 선정과 그 근거, 대상 공고들의 V6 값)를 한 번에 모으는 use case를 소유한다(ADR 0124, #1004).
 *
 * 넣을 공고·확장·공고 상세가 같은 업체 결정(`DecideLearnedPick`)을 쓰므로 그 결정 안에 이 재료를 실어 한 곳에서 만든다. 재료를 못 읽어도
 * 값 화면 전체를 잃지 않는다 — 빠진 재료는 null로 두고, 값 칸은 지금 차례대로 나간다. 성적이 없다는 것과 읽기가 실패했다는 것을 가르기
 * 위해 실패는 선정까지 통째로 null이다(선정을 `few-records`로 지어내지 않는다, AGENTS 3).
 */
import { Effect } from "effect";

import type { DecideSegmentPick, SegmentPickDecision } from "./decide-segment-pick";
import type { DecideValueModelSelection, ValueModelSelectionView } from "./decide-value-model-selection";

export interface FirmValueModels {
  readonly selection: ValueModelSelectionView;
  /** V6 계산을 못 했으면(읽기 실패) null이다. 기억 문턱 미달은 `not-applicable` 결정으로 온다. */
  readonly segment: SegmentPickDecision | null;
}

export class DecideFirmValueModels {
  constructor(
    private readonly selection: DecideValueModelSelection,
    private readonly segment: DecideSegmentPick,
  ) {}

  async decide(input: {
    readonly supplierPartyId: bigint;
    readonly auctionAttemptIds: readonly bigint[];
  }): Promise<FirmValueModels | null> {
    const [selection, segment] = await Promise.all([
      Effect.runPromise(this.selection.decide(input.supplierPartyId)).catch(() => null),
      this.segment.decide(input).catch(() => null),
    ]);
    return selection === null ? null : { selection, segment };
  }
}
