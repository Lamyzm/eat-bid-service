/**
 * @module 책임: 계정이 지난 공고에서 받은 eatbid 값과 낙찰 여부를 한곳에서 정한다(ADR 0142, #1416). 홈, 결과, 공고 상세, 개찰일이 모두 이 계산에 묻고,
 * 나누기 스위치가 꺼져 있으면 재생 성적의 값을 그대로 낸다.
 *
 * K2·V6·B0 줄은 업체 하나를 따로 본 성적이라 나누지 않는다. 나누는 것은 화면의 `eatbid 추천`이 되는 선정 값뿐이다.
 */
import type { BidRate, Money } from "@eatbid/domain";

import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../../account/application/registered-business-reader";
import {
  readReplayValues,
  REPLAY_NOT_COMPUTED,
  replayKey,
  replayValues,
  type LedgerReplay,
  type ReplayFacts,
  type ReplayValueReader,
  type ReplayValuesRecord,
} from "../../../application/auction-ledger-replay";
import { ledgerAmount } from "../../../application/auction-ledger-row";
import { METHOD_MODEL } from "../../../application/decide-business-value";
import { positionBaseRelativeRate } from "../../../domain/bid-position-rule";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import { multipleText } from "../../../domain/market-position-pick";
import type { PastSplitFirm, PastSplitValue } from "../domain/past-value-split";
import { amountKey } from "./account-values";
import type { PastSplits } from "./past-splits";
import { byAuctionOf, type AssignmentsByAuction } from "./plan-auction-assignments";
import type { StoredValueSplitAssignment, ValueSplitState, ValueSplitStore } from "./value-split-store";

export type PartyReplayFacts = ReplayFacts & { readonly supplierPartyId: bigint };

export interface AccountReplayRecord {
  /** 읽은 재생 성적 활성 build다. */
  readonly build: ReplayValuesRecord["build"];
  /** 업체·공고마다의 지난 값이다. 열쇠는 `replayKey`다. */
  readonly values: ReadonlyMap<string, LedgerReplay>;
  /** 방식 줄(K2·V6·B0)과 달 성적의 재료다. 나누지 않은 값이다. */
  readonly read: ReplayValuesRecord;
}

/** 나누기가 켜진 서버에만 있는 재료다. */
export interface PastSplitSources {
  readonly snapshot: UnitOfWork;
  readonly businesses: Pick<RegisteredBusinessReader, "list">;
  readonly store: Pick<ValueSplitStore, "read">;
  readonly past: PastSplits;
}

/** 계정의 활성 업체 하나다. 업체 하나에 사업장이 여럿이면 사업자번호를 모두 든다. */
interface Member {
  readonly supplierPartyId: bigint;
  readonly registeredBusinessId: bigint;
  readonly businessNumbers: ReadonlySet<string>;
}

export class AccountReplayValues {
  constructor(private readonly replay: ReplayValueReader | null, private readonly split: PastSplitSources | null = null) {}

  /**
   * `facts`는 부르는 쪽이 이미 소유를 판정한 사업장의 줄이다. 사업장을 일부만 골라 물어도 값은 계정의 활성 사업장 전부로 나눈다 — 고른 사업장에 따라 같은
   * 공고의 값이 달라지면 화면끼리 맞지 않는다. `withMonths`는 하한 90% 공고가 없어도 달 성적까지 읽을 업체와 공고다(공고 상세의 방식 고르기).
   */
  async read(input: {
    readonly workspaceId: bigint;
    readonly facts: readonly PartyReplayFacts[];
    readonly withMonths?: { readonly supplierPartyIds: readonly bigint[]; readonly auctionAttemptIds: readonly bigint[] };
  }): Promise<AccountReplayRecord> {
    const { workspaceId, facts, withMonths } = input;
    const offered = facts.filter((fact) => fact.floorRate === LEARNED_PICK_FLOOR_RATE);
    if (this.split === null || offered.length === 0) return readReplayValues(this.replay, facts, withMonths);
    const byAuction = new Map(offered.map((fact) => [fact.auctionAttemptId, fact]));
    const { members, state } = await this.accountOf(this.split, workspaceId, [...byAuction.keys()]);
    const shared = offeredTo([...byAuction.values()], members);
    const own = await readReplayValues(this.replay, [...facts, ...shared], withMonths);
    const receivedIn = receivedOf(state);
    const targets = [...byAuction.values()].flatMap((fact) => {
      const firms = members.flatMap((member) => firmOf(member, fact, own, receivedIn));
      return isSplit(firms) ? [{ auctionAttemptId: fact.auctionAttemptId, openedAt: fact.openedAt, baseAmount: fact.baseAmount, firms }] : [];
    });
    if (targets.length === 0) return own;
    const splits = await this.split.past.resolve({ supplierPartyIds: members.map((member) => member.supplierPartyId), targets });
    const values = new Map(own.values);
    for (const target of targets) {
      const split = splits.get(target.auctionAttemptId) ?? null;
      for (const member of members) {
        const key = replayKey(member.supplierPartyId, target.auctionAttemptId);
        const before = own.values.get(key);
        // 재생 성적이 없는 업체는 지금처럼 계산 전이다. 방식 줄이 없는데 추천 값만 서지 않게 한다.
        if (before?.state !== "value") continue;
        const recorded = receivedIn(member, target.auctionAttemptId, target.baseAmount).recorded;
        values.set(key, splitValueOf(before, target.baseAmount, split?.get(member.supplierPartyId), recorded));
      }
    }
    return { ...own, values };
  }

  private accountOf(split: PastSplitSources, workspaceId: bigint, auctionAttemptIds: readonly bigint[]): Promise<{ readonly members: readonly Member[]; readonly state: ValueSplitState }> {
    return split.snapshot.run(async (handle) => {
      const businesses = await split.businesses.list(handle, workspaceId);
      const members = new Map<bigint, Member>();
      for (const business of [...businesses].sort((left, right) => left.registeredBusinessId < right.registeredBusinessId ? -1 : 1)) {
        if (business.supplier.kind !== "linked") continue;
        const { supplierPartyId } = business.supplier;
        const known = members.get(supplierPartyId);
        members.set(supplierPartyId, {
          supplierPartyId,
          registeredBusinessId: known?.registeredBusinessId ?? business.registeredBusinessId,
          businessNumbers: new Set([...known?.businessNumbers ?? [], business.businessNumber]),
        });
      }
      return {
        members: [...members.values()],
        state: await split.store.read(handle, {
          workspaceId, auctionAttemptIds, businessNumbers: [...members.values()].flatMap((member) => [...member.businessNumbers]),
        }),
      };
    });
  }
}

/** 하한 90% 공고 × 계정 업체다. 고르지 않은 형제의 모델 값도 있어야 나눈다. */
function offeredTo(facts: readonly PartyReplayFacts[], members: readonly Member[]): readonly PartyReplayFacts[] {
  return facts.flatMap((fact) => members.map((member) => ({ ...fact, supplierPartyId: member.supplierPartyId })));
}

/** 업체 하나가 공고 하나에서 받은 배정이다. */
interface Received {
  /** 이 기초금액에 남은 기록이다. */
  readonly recorded: StoredValueSplitAssignment | null;
  readonly carriedCell: number | null;
  readonly elsewhereCell: number | null;
}

type ReceivedIn = (member: Member, auctionAttemptId: bigint, baseAmount: Money) => Received;

/** 앞으로 넣을 공고와 같은 차례로 찾는다: 이 기초금액의 기록, 기초금액이 바뀌기 전 마지막 기록, 다른 계정에서 같은 사업자번호가 받은 기록이다. */
function receivedOf(state: ValueSplitState): ReceivedIn {
  const mine = byAuctionOf(state.assignments);
  const elsewhere = byAuctionOf(state.elsewhere);
  return (member, auctionAttemptId, baseAmount) => {
    const of = (assignments: AssignmentsByAuction) => (assignments.get(auctionAttemptId) ?? []).filter((entry) => member.businessNumbers.has(entry.businessNumber));
    const atBase = (entry: StoredValueSplitAssignment) => amountKey(entry.baseAmount) === amountKey(baseAmount);
    const [own, theirs] = [of(mine), of(elsewhere)];
    return {
      recorded: own.find(atBase) ?? null,
      carriedCell: own.at(-1)?.cell ?? null,
      elsewhereCell: (theirs.find(atBase) ?? theirs.at(-1))?.cell ?? null,
    };
  };
}

/** 이 공고에서 값이나 기록이 있는 업체다. 둘 다 없으면 나눌 것이 없어 빠지고, 실제로 넣었으면 그 투찰은 경쟁으로 남는다. */
function firmOf(member: Member, fact: PartyReplayFacts, own: AccountReplayRecord, receivedIn: ReceivedIn): readonly PastSplitFirm[] {
  const { supplierPartyId, registeredBusinessId } = member;
  const { recorded, carriedCell, elsewhereCell } = receivedIn(member, fact.auctionAttemptId, fact.baseAmount);
  const value = own.values.get(replayKey(supplierPartyId, fact.auctionAttemptId));
  const ownCell = value?.state !== "value" ? null
    : own.read.byParty.get(supplierPartyId)?.rounds.get(fact.auctionAttemptId)?.get(value.modelId)?.multipleTenThousandths ?? null;
  if (ownCell === null && recorded === null && carriedCell === null) return [];
  return [{
    supplierPartyId, registeredBusinessId, ownCell, carriedCell, elsewhereCell,
    recorded: recorded === null ? null : { cell: recorded.cell, sequence: recorded.sequence },
  }];
}

/** 재생 성적의 값과 달라질 수 있는 공고인가다. 혼자 넣었고 받은 기록도 그 값이면 재생 성적의 값과 낙찰을 그대로 쓴다. */
function isSplit(firms: readonly PastSplitFirm[]): boolean {
  if (firms.every((firm) => firm.ownCell === null)) return false;
  const [only] = firms;
  return firms.length > 1 || (only!.recorded?.cell ?? only!.carriedCell ?? only!.elsewhereCell ?? only!.ownCell) !== only!.ownCell;
}

function splitValueOf(
  before: Extract<LedgerReplay, { state: "value" }>,
  baseAmount: Money,
  split: PastSplitValue | undefined,
  recorded: StoredValueSplitAssignment | null,
): LedgerReplay {
  // 공고 사실을 찾지 못해 누가 낙찰인지 견주지 못했다. 나누지 않은 값을 내면 형제와 같은 값이 되므로 계산 전으로 둔다.
  if (split === undefined) return REPLAY_NOT_COMPUTED;
  const rate = positionBaseRelativeRate(LEARNED_PICK_FLOOR_RATE as BidRate, multipleText(split.cell));
  return {
    state: "value",
    value: { rate, amount: ledgerAmount(baseAmount, rate) },
    // 기록이 전국 규칙이면 방식 목록에 줄이 없다. 그 달 선정 방식의 이름을 그대로 둔다.
    modelId: (recorded === null ? null : METHOD_MODEL[recorded.method]) ?? before.modelId,
    won: split.won,
    inSample: before.inSample,
  };
}
