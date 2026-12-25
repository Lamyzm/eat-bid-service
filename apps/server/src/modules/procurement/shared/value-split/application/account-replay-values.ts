/**
 * @module 책임: 계정이 지난 공고에서 받은 eatbid 값과 낙찰 여부를 한곳에서 정한다(ADR 0142, #1416). 홈, 결과, 공고 상세, 개찰일이 모두 이 계산에 묻고,
 * 나누기 스위치가 꺼져 있으면 재생 성적의 값을 그대로 낸다.
 *
 * K2·V6·B0 줄은 업체 하나를 따로 본 성적이라 나누지 않는다. 나누는 것은 화면의 `eatbid 추천`이 되는 선정 값뿐이다.
 */
import type { Money } from "@eatbid/domain";

import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../../../account/application/registered-business-reader";
import {
  readReplayValues,
  REPLAY_NOT_COMPUTED,
  replayKey,
  type LedgerReplay,
  type ReplayFacts,
  type ReplayValueReader,
  type ReplayValuesRecord,
} from "../../../application/auction-ledger-replay";
import { METHOD_MODEL } from "../../../application/decide-business-value";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import type { SelectableValueModel } from "../../../domain/value-model-selection";
import { PAST_SPLIT_RULE_VERSION, type PastSplitFirm, type PastSplitValue } from "../domain/past-value-split";
import type { PastSplits } from "./past-splits";
import { cellValueOf, receivedIn, reservedIn, type ReceivedIn } from "./received-cells";
import { tellsMethod } from "./value-split-record";
import type { StoredValueSplitAssignment, ValueSplitState, ValueSplitStore } from "./value-split-store";

/** 업체마다 따로 본 재생 성적이다. */
type OwnReplay = Awaited<ReturnType<typeof readReplayValues>>;
export type PartyReplayFacts = ReplayFacts & { readonly supplierPartyId: bigint };

export interface AccountReplayRecord {
  /** 읽은 재생 성적 활성 build다. */
  readonly build: ReplayValuesRecord["build"];
  /** 물은 업체·공고마다의 지난 값이다. 묻지 않은 형제 업체의 값은 없다. 열쇠는 `replayKey`다. */
  readonly values: ReadonlyMap<string, LedgerReplay>;
  /** 방식 줄(K2·V6·B0)과 달 성적의 재료다. 업체 하나를 따로 본 성적이라 나누지 않는다. */
  readonly unsplit: ReplayValuesRecord;
  /** 나눈 공고가 하나라도 있으면 그 규칙의 판이다. 없으면 null이고 값은 재생 성적 그대로다. */
  readonly splitRule: string | null;
}

/** 나눈 값이 든 숫자의 계산 판이다. 같은 이름의 판이 스위치에 따라 다른 숫자를 내지 않게 한다(AGENTS 7). */
export function splitCalculationVersion(version: string, splitRule: string | null): string {
  return splitRule === null ? version : `${version}+${splitRule}`;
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
    if (this.split === null || offered.length === 0) return unsplitRecord(await readReplayValues(this.replay, facts, withMonths));
    const byAuction = new Map(offered.map((fact) => [fact.auctionAttemptId, fact]));
    const { members, state } = await this.accountOf(this.split, workspaceId, [...byAuction.keys()]);
    const byParty = new Map(members.map((member) => [member.supplierPartyId, member]));
    // 고르지 않은 형제의 모델 값도 있어야 나눈다. 줄은 함께 읽고, 형제의 칸은 값을 나눌 공고에서만 고른다.
    const own = await readReplayValues(this.replay, facts, {
      supplierPartyIds: [...withMonths?.supplierPartyIds ?? [], ...byParty.keys()], auctionAttemptIds: withMonths?.auctionAttemptIds ?? [],
    });
    const received = receivedIn(state);
    const reserved = reservedIn(state, new Set(members.flatMap((member) => [...member.businessNumbers])));
    const targets = [...byAuction.values()].flatMap((fact) => {
      const firms = members.flatMap((member) => firmOf(member, fact, own, received));
      const reservedCells = reserved(fact.auctionAttemptId, fact.baseAmount);
      return isSplit(firms, reservedCells)
        ? [{ auctionAttemptId: fact.auctionAttemptId, openedAt: fact.openedAt, baseAmount: fact.baseAmount, firms, reservedCells }]
        : [];
    });
    if (targets.length === 0) return unsplitRecord(own);
    const splits = await this.split.past.resolve({ supplierPartyIds: members.map((member) => member.supplierPartyId), targets });
    const targeted = new Set(targets.map((target) => target.auctionAttemptId));
    const values = new Map(own.values);
    for (const { supplierPartyId, auctionAttemptId, baseAmount } of offered) {
      const member = byParty.get(supplierPartyId);
      const key = replayKey(supplierPartyId, auctionAttemptId);
      const before = own.values.get(key);
      // 재생 성적이 없는 업체는 지금처럼 계산 전이다. 방식 줄이 없는데 추천 값만 서지 않게 한다.
      if (member === undefined || !targeted.has(auctionAttemptId) || before?.state !== "value") continue;
      const recorded = received(member.businessNumbers, auctionAttemptId, baseAmount).recorded;
      values.set(key, splitValueOf(before, baseAmount, splits.get(auctionAttemptId)?.get(supplierPartyId), recorded));
    }
    return { build: own.build, values, unsplit: own.read, splitRule: PAST_SPLIT_RULE_VERSION };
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

/** 재생 성적의 값을 그대로 낸다. */
function unsplitRecord(read: OwnReplay): AccountReplayRecord {
  return { build: read.build, values: read.values, unsplit: read.read, splitRule: null };
}

/** 이 공고에서 값이나 기록이 있는 업체다. 둘 다 없으면 나눌 것이 없어 빠지고, 실제로 넣었으면 그 투찰은 경쟁으로 남는다. */
function firmOf(member: Member, fact: PartyReplayFacts, own: OwnReplay, received: ReceivedIn): readonly PastSplitFirm[] {
  const { supplierPartyId, registeredBusinessId } = member;
  const { recorded, last, elsewhereCell } = received(member.businessNumbers, fact.auctionAttemptId, fact.baseAmount);
  const ownCell = own.selected(supplierPartyId, fact)?.multipleTenThousandths ?? null;
  if (ownCell === null && last === null) return [];
  return [{
    supplierPartyId, registeredBusinessId, ownCell, carriedCell: last?.cell ?? null, elsewhereCell,
    recorded: recorded === null ? null : { cell: recorded.cell, sequence: recorded.sequence },
  }];
}

/** 재생 성적의 값과 달라질 수 있는 공고인가다. 혼자 넣었고 받은 기록도 그 값이면 재생 성적의 값과 낙찰을 그대로 쓴다. */
function isSplit(firms: readonly PastSplitFirm[], reservedCells: readonly number[]): boolean {
  if (firms.every((firm) => firm.ownCell === null)) return false;
  const [only] = firms;
  return firms.length + reservedCells.length > 1 || (only!.recorded?.cell ?? only!.carriedCell ?? only!.elsewhereCell ?? only!.ownCell) !== only!.ownCell;
}

/** 기록의 방법이 가리키는 방식이다. 방식 목록에 줄이 없는 전국 규칙과 방법을 말하지 않는 배정(`tellsMethod`)은 그 달 선정 방식의 이름을 그대로 둔다. */
function recordedModelOf(recorded: StoredValueSplitAssignment | null): SelectableValueModel | null {
  return recorded !== null && tellsMethod(recorded) ? METHOD_MODEL[recorded.method] : null;
}

function splitValueOf(
  before: Extract<LedgerReplay, { state: "value" }>,
  baseAmount: Money,
  split: PastSplitValue | undefined,
  recorded: StoredValueSplitAssignment | null,
): LedgerReplay {
  // 공고 사실을 찾지 못해 누가 낙찰인지 견주지 못했다. 나누지 않은 값을 내면 형제와 같은 값이 되므로 계산 전으로 둔다.
  if (split === undefined) return REPLAY_NOT_COMPUTED;
  return {
    state: "value",
    value: cellValueOf(split.cell, baseAmount),
    modelId: recordedModelOf(recorded) ?? before.modelId,
    won: split.won,
    inSample: before.inSample,
  };
}
