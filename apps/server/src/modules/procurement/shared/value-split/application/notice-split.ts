/**
 * @module 책임: 공고 전체로 값을 나누는 규칙(ADR 0147)으로 `값 받기`를 누른 사업장에 받은 순서대로 배정해 기록하고, 사업장마다 화면에 낼 값을 정한다.
 *
 * 화면을 여는 조회는 배정하지 않는다. 배정은 공고 하나를 잠그고 그 공고에서 이미 나간 값을 모두 읽은 뒤에만 한다. 다른 계정의 배정은 겹치지 않는 값을 고르는
 * 데만 쓰고, 값이나 까닭으로 드러내지 않는다.
 */
import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import { READ_FAILED, type AccountValueRecord } from "../../../application/decide-business-value";
import type { WorkspaceBusinessRecord } from "../../../application/decide-learned-pick";
import { positionAmount } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { NOTICE_SPLIT_RULE_VERSION } from "../domain/plan-notice-split";
import { turnOf } from "../domain/plan-value-split";
import type { DecideAccountValuesInput } from "./account-value-request";
import type { AreaValueLists } from "./area-value-lists";
import { atBase, byAuctionOf, gainsOf, type SplitTarget } from "./plan-auction-assignments";
import { planNoticeAssignments, type PlannedNotice } from "./plan-notice-assignments";
import { readRecentBidders, recentBusinessIds } from "./recent-bidders";
import type { ValueSplitPolicy, ValuesByAuction } from "./value-split-policy";
import { assignedValueOf } from "./value-split-record";
import type { NoticeSplitStore, StoredValueSplitAssignment } from "./value-split-store";

const NOTHING: PlannedNotice = { received: [], added: [], unread: false };

export class NoticeSplit implements ValueSplitPolicy {
  constructor(
    private readonly transactions: UnitOfWork,
    private readonly store: NoticeSplitStore,
    private readonly lists: Pick<AreaValueLists, "listFor">,
  ) {}

  /** 사업장이 하나인 계정도 다른 고객과 나누므로 받기 전에는 감춘다. */
  hidesValues(): boolean {
    return true;
  }

  async settleValues(input: DecideAccountValuesInput, targets: readonly SplitTarget[]): Promise<ValuesByAuction> {
    const { valued: { businesses }, workspaceId } = input;
    const state = await this.transactions.run((transaction) => this.store.read(transaction, {
      workspaceId, businessNumbers: [], auctionAttemptIds: targets.map((target) => target.auctionAttemptId),
    }));
    const byAuction = byAuctionOf(state.assignments);
    const values = new Map<bigint, ReadonlyMap<bigint, AccountValueRecord>>();
    for (const target of targets) {
      const { auctionAttemptId } = target;
      const received = byAuction.get(auctionAttemptId) ?? [];
      if (received.length === 0 && state.shownAuctionIds.has(auctionAttemptId)) continue; // 나누기를 켜기 전에 본 공고다. 보인 값을 바꾸지 않는다.
      const planned = await this.receive(input, target, received);
      values.set(auctionAttemptId, new Map(businesses.map((business) =>
        [business.registeredBusinessId, valueOf({ business, target, received, planned, purpose: input.purpose.kind })])));
    }
    return values;
  }

  /** 받기를 누른 사업장 가운데 아직 이 기초금액의 값이 없는 곳에 배정한다. 받기가 아니거나 모두 받았으면 아무것도 하지 않는다. */
  private async receive(input: DecideAccountValuesInput, target: SplitTarget, received: readonly StoredValueSplitAssignment[]): Promise<PlannedNotice> {
    const { purpose, valued, workspaceId, asOf } = input;
    if (purpose.kind !== "receive") return NOTHING;
    const { auctionAttemptId } = target;
    const settled = new Set(atBase(received, target).map((assignment) => assignment.businessNumber));
    const asking = valued.businesses.filter((business) => purpose.businessIds.includes(business.registeredBusinessId) && !settled.has(business.businessNumber));
    if (asking.length === 0) return NOTHING;
    const [list, bidders] = await Promise.all([
      this.lists.listFor(auctionAttemptId),
      this.transactions.run((transaction) => readRecentBidders(this.store, transaction, { businesses: asking, asOf, auctionAttemptIds: [auctionAttemptId] })),
    ]);
    // 함께 받는 사업장의 순서는 한 계정 안에서 나눌 때와 같다: 최근에 그 지역·품목에 넣은 사업장이 앞이고, 공고마다 돌린다.
    const turn = turnOf(auctionAttemptId, asking.map((business) => business.registeredBusinessId), recentBusinessIds(asking, bidders.get(auctionAttemptId)));
    const byId = new Map(asking.map((business) => [business.registeredBusinessId, business]));
    const inTurn = turn.flatMap((id) => byId.get(id) ?? []);
    const gainOf = gainsOf(valued);
    const plan = (issued: readonly StoredValueSplitAssignment[]) => planNoticeAssignments({ workspaceId, target, asking: inTurn, issued, list, gainOf });
    // 지난 회차를 훑는 계산을 잠그기 전에 한 번 해 두면, 잠근 뒤의 계산은 기억한 합을 다시 써서 짧다.
    const expected = plan(await this.transactions.run((transaction) => this.store.readNotice(transaction, auctionAttemptId)));
    if (expected.added.length === 0) return expected;
    return this.transactions.run(async (transaction) => {
      await this.store.lockNotice(transaction, auctionAttemptId);
      // 잠그기 전에 다른 요청이 받았을 수 있어 다시 읽고 다시 정한다.
      const planned = plan(await this.store.readNotice(transaction, auctionAttemptId));
      if (planned.added.length > 0) {
        await this.store.append(transaction, { workspaceId, assignedAt: asOf, ruleVersion: NOTICE_SPLIT_RULE_VERSION, assignments: planned.added });
      }
      return planned;
    });
  }
}

/**
 * 이 기초금액으로 받은 값이 있으면 그 값이다. 없으면 묻는 까닭마다 다르다.
 * - 목록과 공고 화면은 자기 값이 있는지도 말하지 않는다. 받기 전에 자기 값을 보이면 받은 값과 견줄 수 있다.
 * - 마감 뒤에는 전에 받은 배수를 새 기초금액으로 다시 만들고, 받은 적이 없으면 원래 받을 값을 낸다.
 * - 받기를 눌렀는데 값이 없으면 까닭을 그대로 낸다. 자기 값이 있는데 배정하지 못했으면 겹칠 수 있는 값을 보이지 않는다.
 */
function valueOf(input: {
  readonly business: WorkspaceBusinessRecord;
  readonly target: SplitTarget;
  readonly received: readonly StoredValueSplitAssignment[];
  readonly planned: PlannedNotice;
  readonly purpose: DecideAccountValuesInput["purpose"]["kind"];
}): AccountValueRecord {
  const { business, target, planned, purpose } = input;
  const ofBusiness = (assignment: StoredValueSplitAssignment) => assignment.businessNumber === business.businessNumber;
  const mine = input.received.filter(ofBusiness);
  // 같은 사업장이 거의 동시에 두 번 누르면 늦은 요청의 배정은 처음 읽은 것에도 새로 정한 것에도 없고 잠근 뒤 읽은 것에만 있다.
  const assigned = atBase(mine, target)[0] ?? planned.received.find(ofBusiness)
    ?? planned.added.find((assignment) => assignment.registeredBusinessId === business.registeredBusinessId);
  if (assigned !== undefined) return assignedValueOf(assigned, business.supplierPartyId);
  if (purpose === "list") return { kind: "not-opened" };
  if (purpose === "open") return { kind: "not-received" };
  const own = target.own.get(business.registeredBusinessId)!;
  if (purpose === "closed") {
    const last = mine.at(-1);
    if (last === undefined) return own;
    const { baseAmount, floorRate } = target;
    return assignedValueOf({ ...last, baseAmount, amount: positionAmount(baseAmount, floorRate, multipleText(last.cell)) }, business.supplierPartyId);
  }
  if (planned.unread) return READ_FAILED;
  return own.kind === "value" ? { kind: "not-computed" } : own;
}
