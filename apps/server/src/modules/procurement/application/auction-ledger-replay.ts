/**
 * @module 책임: 장부 한 줄의 `다시 계산한 값`(PDR-0034) — 그 개찰 달의 이번 달 선정 모델이 그 공고에 냈을 값, 없으면 그 업체 B0 값, 하한
 * 90%가 아니면 드리지 않는 값 — 을 고르는 규칙과 그 재료를 읽는 port를 소유한다(ADR 0128).
 *
 * 값과 재생 낙찰은 dataplane 재생 성적 build가 이미 계산해 두었다(`mart.value_model_score_round`). 여기서는 어느 모델 줄을 낼지만 정한다 —
 * 지금 고객 값 차례(`decide-business-value.ts`: 선정 모델 → 그 업체 B0)와 같은 순서다. 선정은 도메인 `selectValueModel`이 그 달 앞 6달
 * 성적만으로 정하므로, 지난 달의 값을 고를 때 그 달과 뒤 달의 결과가 끼지 않는다(ADR 0027·0062).
 */
import type { Temporal } from "@eatbid/domain";

import { positionBaseRelativeRate } from "../domain/bid-position-rule";
import { kstMonthOf } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import { multipleText } from "../domain/market-position-pick";
import { selectValueModel, type MonthModelWins, type SelectableValueModel } from "../domain/value-model-selection";
import type { AuctionLedgerFactRecord } from "./auction-ledger-reader";
import { ledgerAmount, type LedgerValue } from "./auction-ledger-row";
import { ProcurementDependencyUnavailable } from "./failures";

/** 재생이 한 공고에 한 모델로 낸 값과 그 결과다. */
export interface ReplayRoundRecord {
  readonly modelId: SelectableValueModel;
  readonly multipleTenThousandths: number;
  readonly won: boolean;
  readonly inSample: boolean;
}

/** 업체 하나의 재생 재료다. 달 성적(선정의 입력)과 공고 줄(공고 번호 → 모델 → 줄)은 같은 build에서 읽는다. */
export interface FirmReplayRecord {
  readonly months: readonly MonthModelWins[];
  readonly rounds: ReadonlyMap<bigint, ReadonlyMap<SelectableValueModel, ReplayRoundRecord>>;
}

export interface ReplayValuesRecord {
  /** 읽은 재생 성적 활성 build다. 아직 없으면 null이고 모든 줄이 `not-computed`다. */
  readonly build: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
  readonly byParty: ReadonlyMap<bigint, FirmReplayRecord>;
}

export interface ReplayValueReader {
  /** 물은 업체·공고의 줄만 읽는다. 성적이 없는 업체는 열쇠가 없다. */
  read(input: { readonly supplierPartyIds: readonly bigint[]; readonly auctionAttemptIds: readonly bigint[] }): Promise<ReplayValuesRecord>;
}

export type LedgerReplay =
  | {
    readonly state: "value";
    readonly value: LedgerValue;
    readonly modelId: SelectableValueModel;
    readonly won: boolean;
    readonly inSample: boolean;
  }
  | { readonly state: "none"; readonly reason: "not-offered" | "not-computed" };

/** 다시 계산한 값을 고르는 데 필요한 회차 사실이다. */
export type ReplayFacts = Pick<AuctionLedgerFactRecord, "auctionAttemptId" | "floorRate" | "baseAmount" | "openedAt">;

/**
 * 줄 하나의 다시 계산한 값이다.
 * 1. 하한율을 관측했는데 90%가 아니면 드리지 않는 값이다(ADR 0089 결정 7). 88% 공고에 값을 주지 않는 정책은 지난 공고에도 같다.
 * 2. 그 개찰 달의 선정 모델 줄, 없으면 그 업체 B0 줄이다. 둘 다 없으면(성적 전, 기억 문턱 미달, 하한율 미관측) 계산 전이다.
 */
export function replayOf(fact: ReplayFacts, firm: FirmReplayRecord | undefined, selected?: SelectableValueModel): LedgerReplay {
  if (fact.floorRate !== null && fact.floorRate !== LEARNED_PICK_FLOOR_RATE) return { state: "none", reason: "not-offered" };
  const rounds = firm?.rounds.get(fact.auctionAttemptId);
  if (fact.floorRate === null || firm === undefined || rounds === undefined) return { state: "none", reason: "not-computed" };
  const modelId = selected ?? selectValueModel(firm.months, kstMonthOf(fact.openedAt)).modelId;
  return replayValueOf(fact, rounds.get(modelId) ?? rounds.get("b0"));
}

/**
 * 방식 하나만 본 다시 계산한 값이다(값 방식 집계, #1241). 선정 값(`replayOf`)과 달리 그 방식 줄이 없으면 B0로 물러서지 않고 계산 전이다 —
 * 방식마다의 숫자가 다른 방식의 값을 섞지 않게 한다. 하한율 규칙은 같다.
 */
export function replayModelOf(fact: ReplayFacts, firm: FirmReplayRecord | undefined, modelId: SelectableValueModel): LedgerReplay {
  if (fact.floorRate !== null && fact.floorRate !== LEARNED_PICK_FLOOR_RATE) return { state: "none", reason: "not-offered" };
  if (fact.floorRate === null) return { state: "none", reason: "not-computed" };
  return replayValueOf(fact, firm?.rounds.get(fact.auctionAttemptId)?.get(modelId));
}

function replayValueOf(fact: ReplayFacts, round: ReplayRoundRecord | undefined): LedgerReplay {
  if (round === undefined || fact.floorRate === null) return { state: "none", reason: "not-computed" };
  const rate = positionBaseRelativeRate(fact.floorRate, multipleText(round.multipleTenThousandths));
  return {
    state: "value",
    value: { rate, amount: ledgerAmount(fact.baseAmount, rate) },
    modelId: round.modelId,
    won: round.won,
    inSample: round.inSample,
  };
}

/**
 * 줄 묶음의 다시 계산한 값을 업체·공고마다 낸다. 선정은 업체·달마다 한 번만 정한다 — 같은 달 공고 수백 줄이 사슬을 매번 다시 세지 않게
 * 한다. 열쇠는 `업체:공고`다.
 */
export function replayValues(
  facts: readonly (ReplayFacts & { readonly supplierPartyId: bigint })[],
  read: ReplayValuesRecord,
): ReadonlyMap<string, LedgerReplay> {
  const selections = new Map<string, SelectableValueModel>();
  const out = new Map<string, LedgerReplay>();
  for (const fact of facts) {
    const firm = read.byParty.get(fact.supplierPartyId);
    let selected: SelectableValueModel | undefined;
    if (firm !== undefined) {
      const key = `${fact.supplierPartyId}:${kstMonthOf(fact.openedAt)}`;
      selected = selections.get(key);
      if (selected === undefined) {
        selected = selectValueModel(firm.months, kstMonthOf(fact.openedAt)).modelId;
        selections.set(key, selected);
      }
    }
    out.set(replayKey(fact.supplierPartyId, fact.auctionAttemptId), replayOf(fact, firm, selected));
  }
  return out;
}

export function replayKey(supplierPartyId: bigint, auctionAttemptId: bigint): string {
  return `${supplierPartyId}:${auctionAttemptId}`;
}

export const REPLAY_NOT_COMPUTED: LedgerReplay = { state: "none", reason: "not-computed" };

/**
 * 줄 묶음의 다시 계산한 값을 읽어 고른다. 화면이 쓰는 값은 이 함수가 아니라 계정의 사업장끼리 나눈 `AccountReplayValues`에서 받는다. 다시 계산한 값은
 * 이용권과 상관없이 지난 줄에 싣는다(12-14·12-19 사장님 결정) — 장부는 이미 개찰한 회차만 담으므로 이용권이 가리는 앞으로 넣을 값은 여기 오지 않는다.
 * reader를 비운 채 물었거나 읽기가 실패하면 503이다 — `계산 전`으로 삼키면 값이 있는 공고를 없다고 말한다(AGENTS 3).
 */
export async function readReplayValues(
  reader: ReplayValueReader | null,
  facts: readonly (ReplayFacts & { readonly supplierPartyId: bigint })[],
  /** 하한 90% 공고가 없어도 달 성적까지 읽을 업체와 공고다. */
  withMonths: { readonly supplierPartyIds: readonly bigint[]; readonly auctionAttemptIds: readonly bigint[] } = { supplierPartyIds: [], auctionAttemptIds: [] },
): Promise<{ readonly build: ReplayValuesRecord["build"]; readonly values: ReadonlyMap<string, LedgerReplay>; readonly read: ReplayValuesRecord }> {
  if (reader === null) throw new ProcurementDependencyUnavailable(new Error("replay value reader is not wired"));
  const offered = facts.filter((fact) => fact.floorRate === LEARNED_PICK_FLOOR_RATE);
  const supplierPartyIds = [...new Set([...withMonths.supplierPartyIds, ...offered.map((fact) => fact.supplierPartyId)])];
  const auctionAttemptIds = [...new Set([...withMonths.auctionAttemptIds, ...offered.map((fact) => fact.auctionAttemptId)])];
  const read: ReplayValuesRecord = supplierPartyIds.length === 0
    ? { build: null, byParty: new Map() }
    : await reader.read({ supplierPartyIds, auctionAttemptIds });
  return { build: read.build, values: replayValues(facts, read), read };
}
