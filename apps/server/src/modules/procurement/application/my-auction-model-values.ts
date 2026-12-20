/**
 * @module 책임: 공고 상세가 쓰는 고른 사업장들의 공고마다 값 방식별 지난 값·eatbid 추천 값·달마다의 이번 달 선정을 요청 계정의 등록 사업장
 * 범위로 읽는 use case를 소유한다(PDR-0036 결정 8·10, ADR 0129 결정 3).
 *
 * eatbid 추천 값은 장부·`getMyAuctionReplayValues`와 같은 `replayValues` 한 길로 고른다. 상세가 따로 고르면 같은 공고·같은 사업장에서 결과
 * 화면, 상세 명단, 겹쳐 그린 선정 방식 점이 서로 다른 값을 보인다. 이 use case가 정하는 것은 어느 사업장·회차·방식을 묻는지와 읽는 순서다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { BID_POSITION_RULE } from "../domain/bid-position-rule";
import { kstMonthOf, type KstMonth } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import {
  SELECTABLE_VALUE_MODELS,
  selectValueModel,
  VALUE_MODEL_SELECTION,
  type SelectableValueModel,
  type ValueModelSelectionReason,
} from "../domain/value-model-selection";
import { AUCTION_LEDGER_CALCULATION_VERSION } from "./auction-ledger-row";
import {
  replayKey,
  replayValues,
  type FirmReplayRecord,
  type LedgerReplay,
  type ReplayValueReader,
  type ReplayValuesRecord,
} from "./auction-ledger-replay";
import {
  NATIONAL_RULE_MODEL_ID,
  nationalRuleValueOf,
  replayModelValueOf,
  type ModelValueRecord,
  type NationalRuleRoundReader,
  type NationalRuleRoundRecord,
  type OpenedAuctionFact,
} from "./auction-model-value-cells";
import { ProcurementDependencyUnavailable } from "./failures";
import { selectMyLedgerBusinesses, type MyLedgerBusiness } from "./my-auction-ledger";
import { unreplayableOf, type ReplayAuctionFactReader, type ReplayAuctionFactRecord } from "./my-auction-replay-values";

/** 이 서버가 값을 내는 방식이다. 모델 목록 칸(`include=value-models`)의 순서(K2·V6·B0) 뒤에 업체를 보지 않는 전국 규칙을 둔다. */
export const AUCTION_VALUE_MODELS = [...SELECTABLE_VALUE_MODELS, NATIONAL_RULE_MODEL_ID] as const;
export type AuctionValueModel = (typeof AUCTION_VALUE_MODELS)[number];

export interface MyAuctionModelValuesQuery {
  /** 겹치지 않는 사업장 id이고, 응답은 이 순서다. */
  readonly registeredBusinessIds: readonly bigint[];
  /** 겹치지 않는 공고 id이고, 각 사업장의 줄은 이 순서다. */
  readonly auctionAttemptIds: readonly bigint[];
  /** 물은 방식 id다. null이면 모든 방식이다. 모르는 id는 답하지 않는다. */
  readonly modelIds: readonly string[] | null;
}

export interface ModelValueSelectionRecord {
  readonly month: KstMonth;
  readonly modelId: SelectableValueModel;
  readonly reason: ValueModelSelectionReason;
}

export interface AuctionModelValuesRowRecord {
  readonly auctionAttemptId: bigint;
  readonly openedMonth: KstMonth | null;
  readonly replay: LedgerReplay;
  readonly models: readonly { readonly modelId: AuctionValueModel; readonly value: ModelValueRecord }[];
}

export interface BusinessModelValuesRecord {
  readonly registeredBusinessId: bigint;
  readonly linked: boolean;
  readonly selections: readonly ModelValueSelectionRecord[];
  readonly replayedAuctions: number;
  readonly rows: readonly AuctionModelValuesRowRecord[];
}

export interface MyAuctionModelValuesRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly modelIds: readonly AuctionValueModel[];
  readonly roundSummaryBuildId: bigint | null;
  readonly replayBuild: ReplayValuesRecord["build"];
  readonly selectionRuleVersion: string;
  readonly nationalRuleVersion: string;
  readonly businesses: readonly BusinessModelValuesRecord[];
}

export type MyAuctionModelValuesFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden;

interface SnapshotRead {
  readonly businesses: readonly MyLedgerBusiness[];
  readonly roundSummaryBuildId: bigint | null;
  readonly opened: readonly OpenedAuctionFact[];
  readonly factByAuction: ReadonlyMap<bigint, ReplayAuctionFactRecord>;
  readonly ruleByAuction: ReadonlyMap<bigint, NationalRuleRoundRecord>;
}

export class GetMyAuctionModelValues {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly facts: ReplayAuctionFactReader,
    private readonly rules: NationalRuleRoundReader,
    private readonly replay: ReplayValueReader | null,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly query: MyAuctionModelValuesQuery }): Effect.Effect<
    MyAuctionModelValuesRecord,
    MyAuctionModelValuesFailure
  > {
    return Effect.tryPromise({
      try: () => this.read(input.workspaceId, input.query),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(workspaceId: bigint, query: MyAuctionModelValuesQuery): Promise<MyAuctionModelValuesRecord> {
    // 재생 값 reader가 빠진 배선이면 503이다 — `계산 전`으로 삼키면 값이 있는 공고를 없다고 말한다(AGENTS 3).
    if (this.replay === null) throw new ProcurementDependencyUnavailable(new Error("replay value reader is not wired"));
    const asOf = this.clock.now();
    const modelIds = AUCTION_VALUE_MODELS.filter((model) => query.modelIds === null || query.modelIds.includes(model));
    const read = await this.snapshot.run((handle) => this.readSnapshot(handle, workspaceId, query, modelIds.includes(NATIONAL_RULE_MODEL_ID)));
    // 업체로 이어진 사업장의 업체만 재생 성적에 묻는다. 묻는 업체가 고른 사업장의 업체뿐이라 다른 업체의 재생 줄은 읽지도 않는다. 달 성적은
    // 하한 90% 회차가 없어도 읽는다 — 선정(상세가 처음 켜는 방식)의 재료다.
    const parties = [...new Set(read.businesses.flatMap((business) => business.supplierPartyId === null ? [] : [business.supplierPartyId]))];
    const replay: ReplayValuesRecord = parties.length === 0
      ? { build: null, byParty: new Map() }
      : await this.replay.read({ supplierPartyIds: parties, auctionAttemptIds: query.auctionAttemptIds });
    const recommended = replayValues(parties.flatMap((supplierPartyId) => read.opened.map((fact) => ({ ...fact, supplierPartyId }))), replay);
    return {
      asOf,
      calculationVersion: AUCTION_LEDGER_CALCULATION_VERSION,
      modelIds,
      roundSummaryBuildId: read.roundSummaryBuildId,
      replayBuild: replay.build,
      selectionRuleVersion: VALUE_MODEL_SELECTION.version,
      nationalRuleVersion: BID_POSITION_RULE.version,
      businesses: read.businesses.map((business) => businessRecord(business, { query, asOf, modelIds, read, replay, recommended })),
    };
  }

  private async readSnapshot(
    handle: TransactionHandle,
    workspaceId: bigint,
    query: MyAuctionModelValuesQuery,
    needsRule: boolean,
  ): Promise<SnapshotRead> {
    // 소유 판정을 회차 조회보다 먼저 한다. 고른 사업장 가운데 하나라도 남의 것이면 있는지 없는지 가르지 않고 403이다 — 그 업체가 우리 성적
    // 대상(고객)인지가 값의 유무로 새지 않게 한다(PDR-0032 결정 7).
    const owned = await selectMyLedgerBusinesses(this.businesses, handle, workspaceId, query.registeredBusinessIds);
    const byId = new Map(owned.map((business) => [business.registeredBusinessId, business]));
    const businesses = query.registeredBusinessIds.map((id) => {
      const business = byId.get(id);
      if (business === undefined) throw new RegisteredBusinessForbidden();
      return business;
    });
    const facts = await this.facts.find(handle, query.auctionAttemptIds);
    const opened = facts.rounds.flatMap((round) => round.openedAt === null ? [] : [{ ...round, openedAt: round.openedAt }]);
    // 전국 규칙은 하한 90% 개찰 회차만 센다. 다른 회차는 명단을 읽지 않아도 답이 정해진다(드리지 않는 값·계산 전).
    const ruleTargets = opened.filter((fact) => fact.floorRate === LEARNED_PICK_FLOOR_RATE).map((fact) => fact.auctionAttemptId);
    const rules = needsRule && facts.roundSummaryBuildId !== null && ruleTargets.length > 0
      ? await this.rules.find(handle, facts.roundSummaryBuildId, ruleTargets)
      : [];
    return {
      businesses,
      roundSummaryBuildId: facts.roundSummaryBuildId,
      opened,
      factByAuction: new Map(facts.rounds.map((round) => [round.auctionAttemptId, round])),
      ruleByAuction: new Map(rules.map((round) => [round.auctionAttemptId, round])),
    };
  }
}

interface BusinessContext {
  readonly query: MyAuctionModelValuesQuery;
  readonly asOf: Temporal.Instant;
  readonly modelIds: readonly AuctionValueModel[];
  readonly read: SnapshotRead;
  readonly replay: ReplayValuesRecord;
  readonly recommended: ReadonlyMap<string, LedgerReplay>;
}

/**
 * 사업장 하나의 줄이다. 업체로 이어지지 않은 사업장은 재생 방식 값과 eatbid 추천 값이 없고 선정도 없다. 전국 규칙은 업체를 보지 않으므로 그래도
 * 낸다 — 고객 값과 같다(#533 ④).
 */
function businessRecord(business: MyLedgerBusiness, context: BusinessContext): BusinessModelValuesRecord {
  const { query, read, replay } = context;
  const party = business.supplierPartyId;
  const firm = party === null ? undefined : replay.byParty.get(party);
  const openedByAuction = new Map(read.opened.map((fact) => [fact.auctionAttemptId, fact]));
  const rows = query.auctionAttemptIds.map((auctionAttemptId): AuctionModelValuesRowRecord => {
    const fact = openedByAuction.get(auctionAttemptId);
    const replayed = party === null ? undefined : context.recommended.get(replayKey(party, auctionAttemptId));
    return {
      auctionAttemptId,
      openedMonth: fact === undefined ? null : kstMonthOf(fact.openedAt),
      replay: replayed ?? unreplayableOf(read.factByAuction.get(auctionAttemptId)),
      models: context.modelIds.map((modelId) => ({
        modelId,
        value: modelId === NATIONAL_RULE_MODEL_ID
          ? nationalRuleValueOf(fact, read.ruleByAuction.get(auctionAttemptId))
          : replayModelValueOf(fact, firm, modelId),
      })),
    };
  });
  return {
    registeredBusinessId: business.registeredBusinessId,
    linked: party !== null,
    selections: party === null ? [] : selectionsOf(firm, rows, context.asOf),
    replayedAuctions: firm === undefined ? 0 : rows.filter((row) => row.openedMonth !== null && firm.rounds.has(row.auctionAttemptId)).length,
    rows,
  };
}

/**
 * 물은 회차의 개찰 달과 산출 달의 선정이다. 선정은 도메인 `selectValueModel`이 그 달 앞 6달 성적만으로 정하므로 지난 달의 선정에 그 달과 뒤
 * 달의 결과가 끼지 않는다(ADR 0027·0062). 성적이 없는 업체는 기록이 적어 전국 1등이다 — 값 모델 목록 칸과 같은 답이다.
 */
function selectionsOf(
  firm: FirmReplayRecord | undefined,
  rows: readonly AuctionModelValuesRowRecord[],
  asOf: Temporal.Instant,
): readonly ModelValueSelectionRecord[] {
  const months = new Set<KstMonth>([kstMonthOf(asOf)]);
  for (const row of rows) if (row.openedMonth !== null) months.add(row.openedMonth);
  return [...months].sort().map((month) => {
    const selection = selectValueModel(firm?.months ?? [], month);
    return { month, modelId: selection.modelId, reason: selection.reason };
  });
}
