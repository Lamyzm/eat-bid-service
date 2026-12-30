/**
 * @module 책임: 공고 상세 eatbid 줄이 쓰는 기준 사업장의 공고별 다시 계산한 값을 요청 계정의 등록 사업장 범위로 읽는 use case와, 그 재료인
 * 회차 사실(하한율·기초금액·개찰 시각) port를 소유한다(ADR 0129 결정 3).
 *
 * 값을 고르는 규칙은 장부와 같은 `auction-ledger-replay`의 한 길을 쓴다. 상세가 따로 고르면 같은 공고·같은 사업장에서 결과 화면과 상세가
 * 다른 값을 보인다. 이 use case가 정하는 것은 어느 사업장·어느 회차를 묻는지와, 다시 계산할 수 없는 회차를 어느 말로 내는지뿐이다.
 */
import type { BidRate, Clock, Money, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import { type AccountReplayValues, splitCalculationVersion } from "../shared/value-split/application/account-replay-values";
import { AUCTION_LEDGER_CALCULATION_VERSION } from "./auction-ledger-row";
import {
  REPLAY_NOT_COMPUTED,
  replayKey,
  type LedgerReplay,
  type ReplayValuesRecord,
} from "./auction-ledger-replay";
import { ProcurementDependencyUnavailable } from "./failures";
import { selectMyLedgerBusinesses } from "./my-auction-ledger";

/** 회차 요약(활성 build와 그 뒤 수집, ADR 0140)에 든 회차 하나의 재생 재료다. 장부 줄이 쓰는 같은 열(하한율·기초금액·개찰 시각)이다. */
export interface ReplayAuctionFactRecord {
  readonly auctionAttemptId: bigint;
  /** 개찰 시각이다. 요약에 아직 없으면 null이고, 그 회차에는 재생 줄이 있을 수 없다. */
  readonly openedAt: Temporal.Instant | null;
  readonly floorRate: BidRate | null;
  readonly baseAmount: Money;
  /** 예정가격이다. 개찰 뒤에야 알고, 모르면 null·없음이다. 방식 값이 실제 하한 아래인지(`belowFloor`, #1241)를 셀 때만 쓴다. */
  readonly plannedAmount?: Money | null;
}

export interface ReplayAuctionFactsRecord {
  /** 활성 회차 요약 build다. 아직 없으면 null이고 회차도 없다. */
  readonly roundSummaryBuildId: bigint | null;
  readonly rounds: readonly ReplayAuctionFactRecord[];
}

export interface ReplayAuctionFactReader {
  /**
   * 물은 회차 가운데 회차 요약에 있고 격리되지 않은 것만 낸다. 장부와 같은 회차 요약·같은 격리 규칙이라 같은 공고에서 같은 하한율과
   * 기초금액을 읽는다. 사업장 소유 판정과 같은 스냅샷에서 부른다.
   */
  find(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReplayAuctionFactsRecord>;
}

export interface MyAuctionReplayValuesQuery {
  readonly registeredBusinessId: bigint;
  /** 겹치지 않는 공고 id이고, 응답은 이 순서다. */
  readonly auctionAttemptIds: readonly bigint[];
}

export interface MyAuctionReplayValuesRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  /** 나눈 공고가 들었으면 그 규칙의 판이다. 이 값을 받아 싣는 확장 패널이 자기 계산 판에도 붙인다. */
  readonly splitRule: string | null;
  readonly registeredBusinessId: bigint;
  readonly roundSummaryBuildId: bigint | null;
  readonly replayBuild: ReplayValuesRecord["build"];
  readonly values: readonly { readonly auctionAttemptId: bigint; readonly replay: LedgerReplay }[];
}

export type MyAuctionReplayValuesFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden;

const REPLAY_NOT_OFFERED: LedgerReplay = { state: "none", reason: "not-offered" };

export class GetMyAuctionReplayValues {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly facts: ReplayAuctionFactReader,
    private readonly replay: AccountReplayValues,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly workspaceId: bigint; readonly query: MyAuctionReplayValuesQuery }): Effect.Effect<
    MyAuctionReplayValuesRecord,
    MyAuctionReplayValuesFailure
  > {
    return Effect.tryPromise({
      try: () => this.read(input.workspaceId, input.query),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(workspaceId: bigint, query: MyAuctionReplayValuesQuery): Promise<MyAuctionReplayValuesRecord> {
    const asOf = this.clock.now();
    const read = await this.snapshot.run(async (handle) => {
      // 소유 판정을 회차 조회보다 먼저 한다. 남의 사업장 id면 있는지 없는지 가르지 않고 403이다 — 그 업체가 우리 성적 대상(고객)인지가
      // 값의 유무로 새지 않게 한다(PDR-0032 결정 7).
      const [business] = await selectMyLedgerBusinesses(this.businesses, handle, workspaceId, [query.registeredBusinessId]);
      if (business === undefined) throw new RegisteredBusinessForbidden();
      return { supplierPartyId: business.supplierPartyId, facts: await this.facts.find(handle, query.auctionAttemptIds) };
    });
    const { supplierPartyId } = read;
    const byAuction = new Map(read.facts.rounds.map((round) => [round.auctionAttemptId, round]));
    // 업체로 이어진 사업장의 개찰 회차만 재생 성적에 묻는다. 나누기가 켜져 있으면 같은 계정의 다른 사업장 값도 함께 읽고, 다른 계정의 업체는 묻지 않는다.
    const replayable = supplierPartyId === null
      ? []
      : read.facts.rounds.flatMap((round) => round.openedAt === null ? [] : [{ ...round, openedAt: round.openedAt, supplierPartyId }]);
    const replay = await this.replay.read({ workspaceId, facts: replayable });
    return {
      asOf,
      calculationVersion: splitCalculationVersion(AUCTION_LEDGER_CALCULATION_VERSION, replay.splitRule),
      splitRule: replay.splitRule,
      registeredBusinessId: query.registeredBusinessId,
      roundSummaryBuildId: read.facts.roundSummaryBuildId,
      replayBuild: replay.build,
      values: query.auctionAttemptIds.map((auctionAttemptId) => {
        const round = byAuction.get(auctionAttemptId);
        const replayed = supplierPartyId === null ? undefined : replay.values.get(replayKey(supplierPartyId, auctionAttemptId));
        return { auctionAttemptId, replay: replayed ?? unreplayableOf(round) };
      }),
    };
  }
}

/**
 * 재생 성적에 묻지 못한 회차(요약에 없음·격리, 업체로 잇지 못한 사업장, 개찰 시각 없음)의 말이다. 하한율을 관측했는데 90%가 아니면 그래도
 * 드리지 않는 공고다(ADR 0089 결정 7) — 88% 공고에 값을 주지 않는 정책은 사업장과 상관없다. 나머지는 계산 전이다(AGENTS 3).
 */
export function unreplayableOf(round: ReplayAuctionFactRecord | undefined): LedgerReplay {
  if (round?.floorRate !== undefined && round.floorRate !== null && round.floorRate !== LEARNED_PICK_FLOOR_RATE) return REPLAY_NOT_OFFERED;
  return REPLAY_NOT_COMPUTED;
}
