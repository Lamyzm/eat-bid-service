/**
 * @module 책임: 계정의 사업장 × 공고 값을 한 번에 정한다. 나누기 스위치가 켜졌으면 사업장마다 원래 받을 값을 재료로 나누는 범위의 규칙(`ValueSplitPolicy`)에
 * 물어 그 값을 내고, 꺼졌으면 원래 받을 값을 그대로 낸다(ADR 0142·0147).
 */
import { businessValueFor, READ_FAILED, type AccountValueRecord, type BusinessValueRecord } from "../../../application/decide-business-value";
import { decisionForBusiness, type WorkspaceLearnedPick } from "../../../application/decide-learned-pick";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import type { ValueReads } from "../../value-reads/application/value-reads";
import type { AccountValueAuction, DecideAccountValuesInput } from "./account-value-request";
import { AccountValues } from "./account-values";
import type { SplitTarget } from "./plan-auction-assignments";
import type { ValueSplitPolicy } from "./value-split-policy";

export class DecideAccountValues {
  constructor(
    private readonly reads: ValueReads,
    /** `EATBID_VALUE_SPLIT`이 고른 범위의 규칙이다. null이면 나누지 않고 배정 표를 읽지도 쓰지도 않는다. */
    private readonly policy: ValueSplitPolicy | null,
  ) {}

  /** 사업장끼리 값을 나누는 서버인가다. */
  get splits(): boolean {
    return this.policy !== null;
  }

  /** 열거나 받기 전의 공고에 업체 값을 보이지 않아야 하는 계정인가다(`ValueSplitPolicy`). */
  hidesValues(businessCount: number): boolean {
    return this.policy?.hidesValues(businessCount) ?? false;
  }

  /** 업체 묶음의 맞춤과 아침 갱신을 받기 전에 감추는 서버인가다. 사업장이 하나인 계정에서는 그 맞춤이 곧 그 사업장의 값이다(ADR 0147). */
  get hidesAccountPick(): boolean {
    return this.hidesValues(1);
  }

  /** 값을 정한다. 공고를 열거나 받았으면 규칙이 배정을 남긴다. 배정을 읽거나 쓰지 못한 공고는 원래 값으로 메우지 않고 읽지 못함으로 닫는다. */
  async decide(input: DecideAccountValuesInput): Promise<AccountValues> {
    const { policy } = this;
    const { valued, rows } = input;
    const own = new Map(rows.map((row) => [row.auction.auctionAttemptId, ownValuesOf(valued, row)] as const));
    if (policy === null || valued.businesses.length === 0) return new AccountValues(own);
    const targets = rows.flatMap((row) => targetOf(row, own.get(row.auction.auctionAttemptId)!));
    if (targets.length === 0) return new AccountValues(own);
    const read = await this.reads.read("split", () => policy.settleValues(input, targets));
    const values = new Map<bigint, ReadonlyMap<bigint, AccountValueRecord>>(own);
    const splitAuctionIds = new Set<bigint>();
    for (const { auctionAttemptId } of targets) {
      const decided = read.ok
        ? read.value.get(auctionAttemptId)
        : new Map(valued.businesses.map((business) => [business.registeredBusinessId, READ_FAILED]));
      if (decided === undefined) continue; // 나누기를 켜기 전에 본 공고다. 보인 값을 바꾸지 않는다.
      values.set(auctionAttemptId, decided);
      splitAuctionIds.add(auctionAttemptId);
    }
    return new AccountValues(values, splitAuctionIds);
  }
}

function ownValuesOf(valued: WorkspaceLearnedPick, row: AccountValueAuction): ReadonlyMap<bigint, BusinessValueRecord> {
  return new Map(valued.businesses.map((business) => [
    business.registeredBusinessId,
    businessValueFor({ auction: row.auction, business, access: row.access, learned: decisionForBusiness(valued, business), rule: row.rule }),
  ]));
}

function targetOf(row: AccountValueAuction, own: ReadonlyMap<bigint, BusinessValueRecord>): readonly SplitTarget[] {
  const { auctionAttemptId, baseAmount, floorRate } = row.auction;
  if (baseAmount === null || floorRate !== LEARNED_PICK_FLOOR_RATE || row.access?.kind !== "granted") return [];
  return [{ auctionAttemptId, baseAmount, floorRate, rule: row.rule, own }];
}
