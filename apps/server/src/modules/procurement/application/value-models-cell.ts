/**
 * @module 책임: 업체 결정 하나와 공고 하나에서 값 모델 목록 칸(이번 달 선정, 모델마다 이 공고 값과 최근 6개월 성적)을 만든다(ADR 0124, #1004).
 *
 * 모델마다 이 공고 값은 그 모델이 낸 값 그대로다 — K2는 학습 값 줄(물러선 B0 값이 아니다), B0는 그 업체 혼자의 이번 달 맞춤 한 장, V6는
 * 그 공고의 묶음 칸 배수다. 금액·%는 값 칸과 같은 식(`positionAmount`·`positionBaseRelativeRate`)으로 만든다. 어느 값을 쓰라는 판정은
 * 하지 않는다 — 고객에게 나가는 값 한 칸은 `businessValueFor`가 정한다.
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";

import { positionBaseRelativeRate } from "../domain/bid-position-rule";
import type { MarketPickPosition } from "../domain/market-position-pick";
import { SELECTABLE_VALUE_MODELS, type SelectableValueModel, type ValueModelSelection } from "../domain/value-model-selection";
import type { AuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import { decisionForBusiness, learnedPickFor, type LearnedPickDecision, type WorkspaceLearnedPick } from "./decide-learned-pick";
import { marketPickFor } from "./decide-market-pick";
import type { AccountValues, SplitValue } from "../shared/value-split/application/account-values";

type Position = Omit<MarketPickPosition, "order">;

export interface ValueModelLineRecord {
  readonly modelId: SelectableValueModel;
  readonly value: Position | null;
  readonly windowWins: number | null;
}

export interface ValueModelsCellRecord {
  readonly selection: ValueModelSelection;
  readonly scoreComputedAt: Temporal.Instant | null;
  readonly models: readonly ValueModelLineRecord[];
}

/**
 * 값 모델 재료가 없는 결정(요청하지 않음, 읽기 실패, 업체 미연결)이면 null이다. 하한율·기초금액을 몰라 어느 모델도 값을 못 내는 공고도
 * 선정과 성적은 보인다 — 값만 null이다.
 */
export function valueModelsCellFor(
  decision: LearnedPickDecision,
  auction: { readonly auctionAttemptId: bigint; readonly baseAmount: Money | null; readonly floorRate: BidRate | null },
): ValueModelsCellRecord | null {
  if (decision.kind !== "on" || decision.models === undefined || decision.models === null) return null;
  const { selection, segment } = decision.models;
  const values = auction.baseAmount === null ? null : modelValues(decision, { ...auction, baseAmount: auction.baseAmount });
  return {
    selection: selection.selection,
    scoreComputedAt: selection.score?.computedAt ?? null,
    models: SELECTABLE_VALUE_MODELS.map((modelId) => ({
      modelId,
      value: values?.[modelId] ?? null,
      windowWins: selection.selection.windowWins[modelId],
    })),
  };

  function modelValues(
    on: Extract<LearnedPickDecision, { kind: "on" }>,
    target: { readonly auctionAttemptId: bigint; readonly baseAmount: Money; readonly floorRate: BidRate | null },
  ): Readonly<Record<SelectableValueModel, Position | null>> {
    const learned = learnedPickFor(on, target)?.firm;
    const market = marketPickFor(on.fallback, target);
    const picked = segment?.kind === "picked"
      ? segment.values.find((value) => value.auctionAttemptId === target.auctionAttemptId)
      : undefined;
    return {
      k2: learned?.state === "learned" ? learned.position : null,
      b0: market.state === "applicable"
        ? { amount: market.single.amount, baseRelativeRate: market.single.baseRelativeRate }
        : null,
      v6: picked?.state === "picked" && target.floorRate !== null
        ? { amount: picked.amount, baseRelativeRate: positionBaseRelativeRate(target.floorRate, picked.pick.multiple) }
        : null,
    };
  }
}

export interface BusinessValueModelsRecord {
  readonly registeredBusinessId: bigint;
  readonly cell: ValueModelsCellRecord;
}

/**
 * 계정의 사업장마다 이 공고의 값 모델 목록 칸이다(넣을 공고·공고 상세·확장이 같이 쓴다). 모델 값도 금액이라 배정이 막힌 공고(`access`가
 * `granted`가 아님)에는 값을 싣지 않고 선정·성적만 둔다. 사업장끼리 값을 나눈 공고의 줄은 값 칸을 따른다(ADR 0142, `followSplit`). 업체로 이어지지 않았거나 재료를 못 읽은 사업장은 빠진다.
 */
export function businessValueModelsFor(
  valued: WorkspaceLearnedPick,
  auction: { readonly auctionAttemptId: bigint; readonly baseAmount: Money | null; readonly floorRate: BidRate | null },
  access: AuctionAmountAccess | null,
  values: AccountValues,
): readonly BusinessValueModelsRecord[] {
  const target = { ...auction, baseAmount: access?.kind === "granted" ? auction.baseAmount : null };
  return valued.businesses.flatMap((business) => {
    const cell = valueModelsCellFor(decisionForBusiness(valued, business), target);
    if (cell === null) return [];
    const split = values.splitOf(auction.auctionAttemptId, business.registeredBusinessId);
    return [{ registeredBusinessId: business.registeredBusinessId, cell: split === null ? cell : followSplit(cell, split) }];
  });
}

/**
 * 나눈 공고의 모델 줄이다. 값 칸이 값을 내지 않았으면 모델 줄도 비운다 — 모델 줄이 나누기 전 금액을 먼저 보이면 안 된다. 값을 낸 모델의 줄은 배정한
 * 값이다. 선정 모델이 다른 모델이면(배정한 뒤 학습 값이 오거나 달이 바뀜) 선정 줄을 비운다 — 선정 줄에 큰 값과 다른 금액이 서지 않게 한다.
 */
function followSplit(cell: ValueModelsCellRecord, split: SplitValue): ValueModelsCellRecord {
  const valueOf = (line: ValueModelsCellRecord["models"][number]) => {
    if (split.kind === "withheld" || line.value === null) return null;
    if (line.modelId === split.modelId) return split.position;
    return line.modelId === cell.selection.modelId ? null : line.value;
  };
  return { ...cell, models: cell.models.map((line) => ({ ...line, value: valueOf(line) })) };
}
