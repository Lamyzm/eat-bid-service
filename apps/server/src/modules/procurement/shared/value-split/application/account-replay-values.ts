/**
 * @module 책임: 계정이 지난 공고에서 받은 eatbid 값과 낙찰 여부를 한곳에서 정한다(ADR 0148 결정 9, #1571). 홈, 결과, 공고 상세, 개찰일이 모두 이 계산에
 * 묻고, 번호표 스위치가 꺼져 있으면 재생 성적에서 그 달 선정 값을 그대로 낸다.
 *
 * K2·V6·B0 줄은 업체 하나를 따로 본 성적이라 번호표를 쓰지 않는다. 번호표가 정하는 것은 화면의 `eatbid 추천`이 되는 값뿐이다.
 */
import { Temporal, type Clock } from "@eatbid/domain";

import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import { LongComputation } from "../../../../../platform/event-loop/long-computation";
import type { RegisteredBusinessReader } from "../../../../account/application/registered-business-reader";
import {
  readReplayRecord,
  readReplayValues,
  REPLAY_NOT_COMPUTED,
  replayKey,
  replayModelOf,
  type LedgerReplay,
  type ReplayFacts,
  type ReplayRoundRecord,
  type ReplayValueReader,
  type ReplayValuesRecord,
} from "../../../application/auction-ledger-replay";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import { PAST_SPLIT_RULE_VERSION } from "../domain/past-value-split";
import { pastGroupsOf, type PastGroup, type PastSplitTarget } from "./past-rounds";
import type { PastSplit, PastSplits } from "./past-splits";
import { cellValueOf } from "./cell-value";
import { ticketGroupsOf, withUngrouped } from "./ticket-group";
import type { TicketStore } from "./ticket-store";

export type PartyReplayFacts = ReplayFacts & { readonly supplierPartyId: bigint };

/** 계정의 묶음과, 번호를 처음 저장한 시각이다. 그 시각 앞에 개찰한 공고에는 번호가 없다. */
interface AccountTicketGroups {
  readonly groups: readonly PastGroup[];
  readonly firstTicketAt: Temporal.Instant | null;
}

export interface AccountReplayRecord {
  /** 읽은 재생 성적 활성 build다. */
  readonly build: ReplayValuesRecord["build"];
  /** 물은 업체·공고마다의 지난 값이다. 묻지 않은 형제 업체의 값은 없다. 열쇠는 `replayKey`다. */
  readonly values: ReadonlyMap<string, LedgerReplay>;
  /** 방식 줄(K2·V6·B0)과 달 성적의 재료다. 업체 하나를 따로 본 성적이라 번호표를 쓰지 않는다. */
  readonly unsplit: ReplayValuesRecord;
  /** 번호표로 값을 정했으면 그 규칙의 판이다. 스위치가 꺼져 있거나 값을 내는 공고가 없으면 null이다. */
  readonly splitRule: string | null;
}

/** 번호표로 정한 값이 든 숫자의 계산 판이다. 같은 이름의 판이 스위치에 따라 다른 숫자를 내지 않게 한다(AGENTS 7). */
export function splitCalculationVersion(version: string, splitRule: string | null): string {
  return splitRule === null ? version : `${version}+${splitRule}`;
}

/** 번호표를 켠 서버에만 있는 재료다. */
export interface PastSplitSources {
  readonly snapshot: UnitOfWork;
  readonly businesses: Pick<RegisteredBusinessReader, "list">;
  readonly tickets: Pick<TicketStore, "readNumbers" | "firstTicketAt">;
  readonly past: PastSplits;
  readonly clock: Clock;
}

type WithMonths = { readonly supplierPartyIds: readonly bigint[]; readonly auctionAttemptIds: readonly bigint[] };

export class AccountReplayValues {
  constructor(private readonly replay: ReplayValueReader | null, private readonly split: PastSplitSources | null = null) {}

  /**
   * `facts`는 부르는 쪽이 이미 소유를 판정한 사업장의 줄이다. 사업장을 일부만 골라 물어도 값은 묶음의 사업장 전부로 정한다 — 고른 사업장에 따라 같은
   * 공고의 값이 달라지면 화면끼리 맞지 않는다. `withMonths`는 하한 90% 공고가 없어도 달 성적까지 읽을 업체와 공고다(공고 상세의 방식 고르기).
   * 한 응답에서는 물을 공고를 모아 한 번만 부른다. 두 번 부르면 그 사이 이용권이나 등록이 바뀌었을 때 한 화면의 값이 서로 다른 묶음으로 정해진다.
   */
  async read(input: {
    readonly workspaceId: bigint;
    readonly facts: readonly PartyReplayFacts[];
    readonly withMonths?: WithMonths;
    /** 여러 해의 공고를 묻는 화면이 자기 요청의 계산을 넘긴다. 비우면 취소 없이 차례만 나눈다. */
    readonly work?: LongComputation;
  }): Promise<AccountReplayRecord> {
    const { workspaceId, facts, withMonths, work = new LongComputation() } = input;
    if (this.split === null || !facts.some(isOffered)) {
      const { build, values, read } = await readReplayValues(this.replay, facts, withMonths, work);
      return { build, values, unsplit: read, splitRule: null };
    }
    return this.ticketed(this.split, { ticketGroups: await this.groupsOf(this.split, workspaceId), facts, withMonths, work });
  }

  /**
   * 값은 그 달 선정이 아니라 K2로 정한다. K2가 없는 달은 B0로 채우지 않고 `계산 전`이다. 번호도 없고 함께 넣은 묶음 업체도 없는 공고는 재생 성적의
   * K2 줄이 곧 답이라 묻지 않는다. 결과 화면의 공고 대부분이 그렇다.
   */
  private async ticketed(split: PastSplitSources, input: {
    readonly ticketGroups: AccountTicketGroups;
    readonly facts: readonly PartyReplayFacts[];
    readonly withMonths: WithMonths | undefined;
    readonly work: LongComputation;
  }): Promise<AccountReplayRecord> {
    const { facts, withMonths, work, ticketGroups: { groups, firstTicketAt } } = input;
    const parties = groups.flatMap((group) => group.firms.map((firm) => firm.supplierPartyId));
    const record = await readReplayRecord(this.replay, facts, {
      supplierPartyIds: [...withMonths?.supplierPartyIds ?? [], ...parties], auctionAttemptIds: withMonths?.auctionAttemptIds ?? [],
    }, work);
    const own = await ownValuesOf(work, record, parties);
    const offered = new Map<bigint, PartyReplayFacts>();
    for (const fact of facts) {
      if (work.due()) await work.turn();
      if (isOffered(fact)) offered.set(fact.auctionAttemptId, fact);
    }
    const targets: PastSplitTarget[] = [];
    for (const { auctionAttemptId, baseAmount, openedAt } of offered.values()) {
      if (work.due()) await work.turn();
      const values = own.get(auctionAttemptId) ?? new Map<bigint, OwnRound>();
      const mayHaveTicket = firstTicketAt !== null && Temporal.Instant.compare(openedAt, firstTicketAt) > 0;
      if (mayHaveTicket || values.size > 1) targets.push({ auctionAttemptId, baseAmount, own: values });
    }
    const splits = targets.length === 0
      ? new Map<bigint, PastSplit>()
      : await split.past.resolve({ groups, scoreBuildId: record.build?.buildId ?? null, targets });
    const grouped = new Set(parties);
    return {
      build: record.build,
      values: new Map(await work.map(facts, (fact): [string, LedgerReplay] => {
        const alone = replayModelOf(fact, record.byParty.get(fact.supplierPartyId), "k2");
        const asked = isOffered(fact) && grouped.has(fact.supplierPartyId) && splits.has(fact.auctionAttemptId);
        return [
          replayKey(fact.supplierPartyId, fact.auctionAttemptId),
          asked ? splitValueOf(fact, alone, splits.get(fact.auctionAttemptId) ?? null) : alone,
        ];
      })),
      unsplit: record,
      splitRule: PAST_SPLIT_RULE_VERSION,
    };
  }

  /** 이 계정의 사업장이 든 묶음 전부다. 묶음의 다른 사업장은 다른 계정에 등록된 것일 수 있다. */
  private groupsOf(split: PastSplitSources, workspaceId: bigint): Promise<AccountTicketGroups> {
    return split.snapshot.run(async (handle) => {
      const businesses = await split.businesses.list(handle, workspaceId);
      const businessNumbers = businesses.map((business) => business.businessNumber);
      const profiles = await split.tickets.readNumbers(handle, { businessNumbers, at: split.clock.now() });
      const groups = withUngrouped(ticketGroupsOf(profiles, businessNumbers), workspaceId, businesses.map((business) => ({
        businessNumber: business.businessNumber,
        registeredBusinessId: business.registeredBusinessId,
        supplierPartyId: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
      })));
      return { groups: pastGroupsOf(groups.all), firstTicketAt: await split.tickets.firstTicketAt(handle) };
    });
  }
}

const isOffered = (fact: ReplayFacts) => fact.floorRate === LEARNED_PICK_FLOOR_RATE;

type OwnRound = { readonly cell: number; readonly won: boolean };

/** 공고마다, K2 줄이 있는 업체의 값이다. */
async function ownValuesOf(work: LongComputation, record: ReplayValuesRecord, parties: readonly bigint[]): Promise<ReadonlyMap<bigint, ReadonlyMap<bigint, OwnRound>>> {
  const found = new Map<bigint, Map<bigint, OwnRound>>();
  const add = (party: bigint, auction: bigint, round: ReplayRoundRecord) => {
    const values = found.get(auction) ?? new Map<bigint, OwnRound>();
    values.set(party, { cell: round.multipleTenThousandths, won: round.won });
    found.set(auction, values);
  };
  for (const party of parties) {
    for (const [auction, models] of record.byParty.get(party)?.rounds ?? []) {
      if (work.due()) await work.turn();
      const round = models.get("k2");
      if (round !== undefined) add(party, auction, round);
    }
  }
  return found;
}

/** `split`이 null이면 견줄 공고 사실이나 값 목록이 아직 없다. 형제와 겹칠 수 있는 자기 K2를 내지 않고 계산 전으로 둔다. */
function splitValueOf(fact: PartyReplayFacts, alone: LedgerReplay, split: PastSplit): LedgerReplay {
  const given = split?.get(fact.supplierPartyId);
  if (given === undefined) return REPLAY_NOT_COMPUTED;
  return {
    state: "value",
    value: cellValueOf(given.cell, fact.baseAmount),
    modelId: given.modelId,
    won: given.won,
    // 개찰 전에 받은 번호는 그 공고의 결과를 배운 모형에서 나올 수 없다.
    inSample: !given.ticketed && alone.state === "value" && alone.inSample,
  };
}
