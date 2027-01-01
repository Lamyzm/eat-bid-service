/**
 * @module 책임: 이미 개찰한 공고들의 `eatbid 추천` 값과 낙찰 여부를 정하는 port와, 재료를 한 번에 읽어 모두 계산하는 구현을 소유한다(ADR 0148 결정 9).
 * 어느 공고를 물을지와 화면 값으로 바꾸는 일은 모른다.
 */
import type { TransactionHandle, UnitOfWork } from "../../../../../platform/database/unit-of-work";
import { LongComputation } from "../../../../../platform/event-loop/long-computation";
import { kstMonthStart } from "../../../domain/kst-month";
import { pastValuesOf, type PastNotice, type PastRoundValues } from "../domain/past-value-split";
import { bidCountIn, countingMonthsOf, type CountingMonths, type FirmBidMonth, type TicketNotice } from "../domain/ticket-notice-fit";
import { groupedBy } from "./grouped-by";
import { needsLists, needsOrder, needsSeenLines, pastRoundOf, valuesWithoutNotice, type PastAccountFirm, type PastRound, type PastSplitTarget } from "./past-rounds";
import type { TicketStore } from "./ticket-store";

export interface PastSplitQuery {
  /** 묻는 계정이다. 받은 번호를 이 계정이 봤는지 가린다. */
  readonly workspaceId: bigint;
  /** 묻는 계정의 업체 전부다. 번호 없는 공고의 값은 이 업체들끼리만 겹치지 않게 정한다(ADR 0156). */
  readonly firms: readonly PastAccountFirm[];
  /** 공고마다의 K2를 읽은 재생 성적 build다. 값 목록도 이 build에서 읽는다. */
  readonly scoreBuildId: bigint | null;
  readonly targets: readonly PastSplitTarget[];
}

/** 공고 하나의 답이다. 견줄 공고 사실이나 값 목록이 아직 없어 정하지 못하면 null이다. */
export type PastSplit = PastRoundValues | null;

export interface PastSplits {
  /** 답의 열쇠는 물은 공고 전부다. */
  resolve(query: PastSplitQuery): Promise<ReadonlyMap<bigint, PastSplit>>;
}

/** `work`는 읽은 줄을 옮기는 사이에 다른 요청에 차례를 주는 계산이다. 공고마다 투찰 명단이 통째로 와서 줄을 옮기는 일도 길다. */
export interface PastNoticeReader {
  /** 물은 공고 가운데 예정가격과 투찰 명단이 있는 하한 90% 공고의 투찰이다. `supplierPartyIds`의 투찰에는 누구의 것인지 적는다. */
  notices(snapshot: TransactionHandle, query: {
    readonly supplierPartyIds: readonly bigint[];
    readonly auctionAttemptIds: readonly bigint[];
  }, work: LongComputation): Promise<readonly PastNotice[]>;
  /** 재생 성적의 K2 값 목록이다. 공고, 업체 순서의 열쇠다. 목록을 아직 만들지 않은 줄은 없다. */
  lists(snapshot: TransactionHandle, query: {
    readonly scoreBuildId: bigint;
    readonly supplierPartyIds: readonly bigint[];
    readonly auctionAttemptIds: readonly bigint[];
  }, work: LongComputation): Promise<ReadonlyMap<bigint, ReadonlyMap<bigint, readonly number[]>>>;
}

type OrderingStore = Pick<TicketStore, "readTickets" | "readSeenLines" | "readNotices" | "readBidMonths">;
/** 공고 하나에서 업체마다의 횟수를 내는 함수를 만든다. */
type BidCountsOf = (auctionAttemptId: bigint) => (supplierPartyId: bigint) => number;

export class ComputedPastSplits implements PastSplits {
  constructor(private readonly snapshot: UnitOfWork, private readonly reader: PastNoticeReader, private readonly store: OrderingStore) {}

  async resolve({ workspaceId, firms, scoreBuildId, targets }: PastSplitQuery): Promise<ReadonlyMap<bigint, PastSplit>> {
    if (targets.length === 0) return new Map();
    const supplierPartyIds = firms.map((firm) => firm.supplierPartyId);
    const known = new Map<bigint, PastSplit>();
    // 같은 공고를 물은 요청들이 이 계산 하나를 함께 기다린다. 한 요청이 떠나도 멈추지 않게 취소 신호 없이 차례만 나눈다.
    const work = new LongComputation();
    const { waiting, notices, lists, bidCountsOf } = await this.snapshot.run(async (handle) => {
      const tickets = groupedBy(await this.store.readTickets(handle, {
        auctionAttemptIds: targets.map((target) => target.auctionAttemptId),
        businessNumbers: firms.flatMap((firm) => firm.businessNumbers),
      }, work), (ticket) => ticket.auctionAttemptId);
      const ticketsOf = (target: PastSplitTarget) => tickets.get(target.auctionAttemptId) ?? [];
      const unsure = await work.filter(targets, (target) => needsSeenLines(firms, target, ticketsOf(target)));
      const seen = groupedBy(unsure.length === 0 ? [] : await this.store.readSeenLines(handle, {
        workspaceId, auctionAttemptIds: unsure.map((target) => target.auctionAttemptId),
      }, work), (line) => line.auctionAttemptId);
      const rounds: PastRound[] = [];
      for (const target of targets) {
        if (work.due()) await work.turn();
        const round = pastRoundOf(firms, target, ticketsOf(target), seen.get(target.auctionAttemptId) ?? []);
        const answer = valuesWithoutNotice(round);
        if (answer === null) rounds.push(round);
        else known.set(target.auctionAttemptId, answer);
      }
      const listed = rounds.filter(needsLists).map(auctionOf);
      return {
        waiting: rounds,
        notices: rounds.length === 0 ? [] : await this.reader.notices(handle, { supplierPartyIds, auctionAttemptIds: rounds.map(auctionOf) }, work),
        lists: scoreBuildId === null || listed.length === 0
          ? new Map<bigint, ReadonlyMap<bigint, readonly number[]>>()
          : await this.reader.lists(handle, { scoreBuildId, supplierPartyIds, auctionAttemptIds: listed }, work),
        bidCountsOf: await this.bidCounts(handle, supplierPartyIds, rounds.filter(needsOrder).map(auctionOf), work),
      };
    });
    const byId = new Map(notices.map((notice) => [notice.auctionAttemptId, notice]));
    for (const { target, account } of waiting) {
      if (work.due()) await work.turn();
      const { auctionAttemptId } = target;
      const notice = byId.get(auctionAttemptId);
      const cellsOf = lists.get(auctionAttemptId);
      known.set(auctionAttemptId, notice === undefined ? null : pastValuesOf({
        notice,
        account: { ...account, firms: account.firms.map((firm) => ({ ...firm, cells: cellsOf?.get(firm.supplierPartyId) ?? null })) },
        bidCountOf: bidCountsOf(auctionAttemptId),
      }));
    }
    return known;
  }

  /** 차례를 정할 공고마다, 올라온 달 앞 1년에 그 공고의 지역·품목에 넣은 횟수를 센다(결정 5). */
  private async bidCounts(
    handle: TransactionHandle, supplierPartyIds: readonly bigint[], auctionAttemptIds: readonly bigint[], work: LongComputation,
  ): Promise<BidCountsOf> {
    const notices = auctionAttemptIds.length === 0 ? [] : await this.store.readNotices(handle, auctionAttemptIds, work);
    const counted: CountedNotice[] = [];
    for (const [auctionAttemptId, { postedAt, ...notice }] of notices) {
      if (work.due()) await work.turn();
      // 달을 정하는 KST 계산은 느려서 공고마다 한 번만 한다.
      const months = countingMonthsOf(postedAt);
      if (months !== null) counted.push({ auctionAttemptId, ...notice, months });
    }
    if (counted.length === 0) return () => () => 0;
    const bids = await this.store.readBidMonths(handle, {
      supplierPartyIds,
      openedFrom: kstMonthStart(counted.map((notice) => notice.months.from).reduce((first, month) => month < first ? month : first)),
      openedBefore: kstMonthStart(counted.map((notice) => notice.months.before).reduce((last, month) => month > last ? month : last)),
      areaIds: distinct(counted.flatMap((notice) => notice.areaIds)),
      itemIds: distinct(counted.flatMap((notice) => notice.itemIds)),
    }, work);
    return bidCountsIn(counted, bids);
  }
}

type CountedNotice = Omit<TicketNotice, "postedAt"> & { readonly auctionAttemptId: bigint; readonly months: CountingMonths };

/** 같은 달에 올라온, 지역과 품목이 같은 공고끼리는 횟수도 같다. 공고 수천 건이 저마다 한 해 기록을 훑지 않게 그런 공고는 한 번만 센다. */
function bidCountsIn(notices: readonly CountedNotice[], bids: readonly FirmBidMonth[]): BidCountsOf {
  const byFirm = groupedBy(bids, (entry) => entry.supplierPartyId);
  const byId = new Map(notices.map((notice) => [notice.auctionAttemptId, notice]));
  const counts = new Map<string, number>();
  return (auctionAttemptId) => {
    const notice = byId.get(auctionAttemptId);
    if (notice === undefined) return () => 0;
    const alike = `${notice.months.before}|${notice.areaIds.join(",")}|${notice.itemIds.join(",")}`;
    const countOf = bidCountIn(notice, notice.months);
    return (supplierPartyId) => {
      const key = `${supplierPartyId}|${alike}`;
      const count = counts.get(key) ?? countOf(byFirm.get(supplierPartyId) ?? []);
      counts.set(key, count);
      return count;
    };
  };
}

const auctionOf = (round: PastRound): bigint => round.target.auctionAttemptId;

function distinct(values: readonly bigint[]): readonly bigint[] {
  return [...new Set(values)];
}
