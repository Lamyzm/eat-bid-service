/**
 * @module 책임: 업체 하나의 값 모델 재료(이번 달 선정과 그 근거, 대상 공고들의 V6 값)를 한 번에 모으는 use case를 소유한다(ADR 0124, #1004).
 *
 * 넣을 공고·확장·공고 상세가 같은 업체 결정(`DecideLearnedPick`)을 쓰므로 그 결정 안에 이 재료를 실어 한 곳에서 만든다. 재료를 못 읽어도
 * 던지지 않아 공고 목록은 남는다 — 빠진 재료는 null로 두고, 그 재료가 필요한 값 칸만 `businessValueFor`가 읽지 못함으로 닫는다(#1308). 성적이
 * 없다는 것과 읽기가 실패했다는 것을 가르기 위해 실패는 선정까지 통째로 null이다(선정을 `few-records`로 지어내지 않는다, AGENTS 3).
 */
import { Effect } from "effect";

import type { DecideSegmentPick, SegmentPickDecision } from "./decide-segment-pick";
import type { FirmMarketRound } from "./market-round-reader";
import type { DecideValueModelSelection, ValueModelSelectionView } from "./decide-value-model-selection";
import { ValueCheckScoreRowsInvalid } from "./value-check-score-reader";
import type { ValueReads } from "../shared/value-reads/application/value-reads";

export interface FirmValueModels {
  readonly selection: ValueModelSelectionView;
  /**
   * 선정이 V6일 때 null이면 V6 재료를 읽지 못한 것이다. 기억 문턱 미달은 `not-applicable` 결정으로 온다. 선정이 V6가 아니고 모델 목록도
   * 요청하지 않았으면 계산하지 않아 null이다.
   */
  readonly segment: SegmentPickDecision | null;
}

export class DecideFirmValueModels {
  constructor(
    private readonly selection: DecideValueModelSelection,
    private readonly segment: DecideSegmentPick,
    private readonly reads: ValueReads,
  ) {}

  /**
   * 선정은 늘 정한다 — 고객 값 한 칸이 선정 모델을 먼저 쓰기 때문이다(ADR 0124 결정 4). V6는 선정이 V6이거나 모델 목록 전체를 그릴 때만
   * 계산한다. V6 계산은 업체 지난 공고와 시장 집계를 읽어 선정만 필요한 요청에는 무겁다.
   */
  async decide(input: {
    readonly supplierPartyId: bigint;
    readonly auctionAttemptIds: readonly bigint[];
    readonly allModels: boolean;
  }): Promise<FirmValueModels | null> {
    const selection = await this.reads.read("selection", () => Effect.runPromise(this.selection.decide(input.supplierPartyId)));
    if (!selection.ok) return null;
    const needsSegment = input.allModels || selection.value.selection.modelId === "v6";
    if (!needsSegment) return { selection: selection.value, segment: null };
    const segment = await this.reads.read("segment", () =>
      this.segment.decide({ supplierPartyId: input.supplierPartyId, auctionAttemptIds: input.auctionAttemptIds }));
    return { selection: selection.value, segment: segment.ok ? segment.value : null };
  }

  /**
   * 업체 묶음의 재료를 업체 수와 무관한 읽기로 낸다(ADR 0125). 선정은 성적 한 번, V6는 B0가 이미 읽은 업체 시장 회차(`roundsByFirm`)에
   * 대상 특징·시장 집계 한 번을 더한다. 성적 줄이 계약을 어긴 업체만 null이고 다른 업체는 그대로 낸다(#1323). 회차를 못 받았으면(B0 시장 읽기 실패) V6는 null이고 선정은 그대로 낸다.
   */
  async decideFirms(input: {
    readonly supplierPartyIds: readonly bigint[];
    readonly auctionAttemptIds: readonly bigint[];
    readonly allModels: boolean;
    readonly roundsByFirm: ReadonlyMap<bigint, readonly FirmMarketRound[]> | null;
  }): Promise<ReadonlyMap<bigint, FirmValueModels | null>> {
    const read = await this.reads.read("selection", () => Effect.runPromise(this.selection.decideFirms(input.supplierPartyIds)));
    if (!read.ok) return new Map(input.supplierPartyIds.map((id) => [id, null] as const));
    const selections = new Map<bigint, ValueModelSelectionView>();
    let invalid: ValueCheckScoreRowsInvalid | null = null;
    for (const [id, answer] of read.value) {
      if (answer instanceof ValueCheckScoreRowsInvalid) invalid ??= answer;
      else selections.set(id, answer);
    }
    // K2 값 줄(`LearnedPickRowsInvalid`)과 같이 요청마다 한 번만 남긴다. 업체 수로 세면 한 번의 잘못된 적재가 업체 많은 계정에서만 크게 보인다.
    if (invalid !== null) this.reads.fail("selection", invalid);
    const needing = input.supplierPartyIds.filter((id) =>
      selections.has(id) && (input.allModels || selections.get(id)?.selection.modelId === "v6"));
    const rounds = input.roundsByFirm;
    // 회차를 못 받은 까닭은 B0 시장 읽기가 이미 남겼다. 여기서 다시 남기면 한 실패를 두 번 센다.
    const segments = needing.length === 0 || rounds === null
      ? null
      : await this.reads.read("segment", () => this.segment.decideFromRounds({
        roundsByFirm: new Map(needing.map((id) => [id, rounds.get(id) ?? []] as const)),
        auctionAttemptIds: input.auctionAttemptIds,
      }));
    return new Map(input.supplierPartyIds.map((id) => {
      const selection = selections.get(id);
      const segment = segments?.ok === true ? segments.value.get(id) ?? null : null;
      return [id, selection === undefined ? null : { selection, segment }] as const;
    }));
  }
}
