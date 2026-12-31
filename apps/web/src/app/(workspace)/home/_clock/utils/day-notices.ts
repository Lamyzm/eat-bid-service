/**
 * @module 책임: 하루에 마감하는 공고를 한 줄씩 만든다. 아직 넣을 수 있는 공고(넣을 공고 화면과 같은 목록)에 내가 넣고 마감한 공고와 그 결과를 더한다.
 */
import type { OpenAuction } from '@/api/auctions';
import type { MyEnteredAuctionsRead, MyNoticeValueStatesRead } from '@/api/account';
import type { MyHomeClosingRowWire, MyHomeRowWire } from '@eatbid/contracts/api/v2/me';

import { compareInstants, instantMilliseconds, kstTimeOf } from '@/shared/lib/instant-clock';

import { noticeSubject, type NoticeSubject } from '@/app/(workspace)/home/_utils/notice-subject';
import {
  openedNoticesOfHome,
  organizationNameOf,
  waitingNoticesOfHome,
  type NoticeBid,
  type NoticeResult
} from '@/app/(workspace)/home/_utils/notices';

export type EnteredAuction = Extract<
  MyEnteredAuctionsRead,
  { kind: 'entered' }
>['response']['auctions'][number];
export type ValueState = Extract<
  MyNoticeValueStatesRead,
  { kind: 'states' }
>['response']['rows'][number]['state'];

export interface DayResult {
  readonly result: NoticeResult;
  /** 하한 위인 사업장의 등수다. 사업장이 여럿이면 가장 앞선 것이다. 모르거나 하한 위가 아니면 null이다. */
  readonly rank: number | null;
}

export interface DayBid extends NoticeBid {
  /** 넣은 금액이다. 모르면 null이다. */
  readonly amount: string | null;
  /** 이 사업장의 결과다. 개찰하지 않았으면 null이다. */
  readonly result: DayResult | null;
}

/** 목록 한 줄에 드는 공고다. */
export interface LineNotice {
  readonly auctionId: string;
  readonly organization: string;
  readonly subject: NoticeSubject;
  /** 개찰 예정 시각이다. 모르면 null이다. */
  readonly opensAt: string | null;
  readonly baseAmount: string | null;
  /** 아직 넣을 수 있는가다. */
  readonly isOpen: boolean;
  /** 개찰하지 않았으면 null이다. */
  readonly result: DayResult | null;
  /** 넣은 사업장과 넣은 값이다. */
  readonly bids: readonly DayBid[];
  /** eatbid 값이 있는지다. 아직 모르면 null이다. */
  readonly valueState: ValueState | null;
}

/** 그날 마감하는 공고다. */
export interface DayNotice extends LineNotice {
  /** 마감 시각이다. 시각 줄은 이 시각으로 공고를 묶는다. */
  readonly closesAt: string;
}

const hasClosed = (closesAt: string, now: number) => instantMilliseconds(closesAt) <= now;

function listedNotice(
  notice: OpenAuction,
  { now, states }: Pick<DayNoticesInput, 'now' | 'states'>
): readonly DayNotice[] {
  if (notice.closesAt === null) return [];
  const label = notice.organization?.label ?? null;
  return [
    {
      auctionId: notice.auctionAttemptId,
      organization: organizationNameOf(label),
      subject: noticeSubject({
        organization: label,
        itemLabel: notice.itemLabel,
        title: notice.title
      }),
      closesAt: notice.closesAt,
      opensAt: notice.opensAt ?? null,
      baseAmount: notice.baseAmount?.amount ?? null,
      // 화면을 켜 둔 사이 마감된 공고다. 새 목록을 받기 전에도 넣을 수 있다고 하지 않는다.
      isOpen: !hasClosed(notice.closesAt, now),
      result: null,
      bids: [],
      valueState: states?.get(notice.auctionAttemptId) ?? null
    }
  ];
}

/** 원천은 하한미달 줄에도 순위를 적는다. 하한 위인 사업장의 순위만 등수로 쓴다. 공고 상세(`rankedPlace`)와 같은 규칙이다. */
function resultsOf(
  rows: readonly MyHomeRowWire[],
  auctionId: string
): ReadonlyMap<string, DayResult> {
  return new Map(
    rows.flatMap(({ state, ...row }) =>
      row.auctionId === auctionId && state.kind === 'opened'
        ? [
            [
              row.businessId,
              {
                result: state.result,
                rank: state.result === 'above-floor' ? (state.rank?.rank ?? null) : null
              }
            ] as const
          ]
        : []
    )
  );
}

function bestRank(results: ReadonlyMap<string, DayResult>): number | null {
  const ranks = [...results.values()].flatMap(({ rank }) => (rank === null ? [] : [rank]));
  return ranks.length === 0 ? null : Math.min(...ranks);
}

/** 내가 넣고 마감한 공고다. 개찰 시각이 지났는데 명단이 없으면 명단을 기다리는 공고다. */
function myNotices(
  rows: readonly MyHomeRowWire[],
  now: number
): readonly (LineNotice & { readonly opensAt: string })[] {
  const mine = (
    {
      auctionId,
      openedAt,
      organization,
      subject,
      bids
    }: Pick<
      ReturnType<typeof waitingNoticesOfHome>[number],
      'auctionId' | 'openedAt' | 'organization' | 'subject' | 'bids'
    >,
    result: DayResult | null,
    results: ReadonlyMap<string, DayResult> = new Map()
  ) => ({
    auctionId,
    organization,
    subject,
    opensAt: openedAt,
    baseAmount: null,
    isOpen: false,
    result,
    bids: bids.map(({ businessId, rate }) => ({
      businessId,
      rate,
      amount: null,
      result: results.get(businessId) ?? null
    })),
    valueState: null
  });
  return [
    ...openedNoticesOfHome(rows).map((notice) => {
      const results = resultsOf(rows, notice.auctionId);
      return mine(notice, { result: notice.result, rank: bestRank(results) }, results);
    }),
    ...waitingNoticesOfHome(rows).map((notice) =>
      mine(
        notice,
        instantMilliseconds(notice.openedAt) <= now
          ? { result: 'roster-pending', rank: null }
          : null
      )
    )
  ];
}

function bidsOfEntered({ businessIds, amounts }: EnteredAuction): readonly DayBid[] {
  return (
    amounts?.map(({ businessId, rate, amount }) => ({
      businessId,
      rate: rate?.value ?? null,
      amount: amount.amount,
      result: null
    })) ?? businessIds.map((businessId) => ({ businessId, rate: null, amount: null, result: null }))
  );
}

/** 같은 사업장의 값은 하나다. 금액까지 아는 넣은 공고 조회의 값을 앞세우고, 그 조회가 값을 모르면 홈 줄의 값을 남긴다. */
function mergeBids(known: readonly DayBid[], entered: readonly DayBid[]): readonly DayBid[] {
  const bids = new Map(known.map((bid) => [bid.businessId, bid]));
  for (const bid of entered) {
    const before = bids.get(bid.businessId);
    if (before === undefined) bids.set(bid.businessId, bid);
    else if (bid.rate !== null) bids.set(bid.businessId, { ...bid, result: before.result });
  }
  return [...bids.values()];
}

export interface DayNoticesInput {
  readonly now: number;
  /** 그날 마감하는, 아직 넣을 수 있는 공고다. */
  readonly listed: readonly OpenAuction[];
  /** 그날 마감하는 공고에 내가 넣은 줄(공고×사업장)이다. */
  readonly rows: readonly MyHomeClosingRowWire[];
  /** 읽은 목록에는 없어도 서버가 넣을 공고가 있다고 센 시각이다. 목록을 끝까지 읽었으면 비어 있다. */
  readonly countedHours: readonly number[];
  readonly entered: ReadonlyMap<string, EnteredAuction> | null;
  readonly states: ReadonlyMap<string, ValueState> | null;
}

/**
 * 마감이 이른 공고부터다. 두 원천에 모두 있는 공고는 한 줄이다. 마감한 공고는 내가 넣은 것만, 그 시각의 넣을 공고가 모두 마감한 뒤에 나온다. 그래야 아직 마감하지 않은
 * 시각의 수가 넣을 공고의 수와 같다(PDR-0046 결정 1).
 */
export function dayNotices({
  listed,
  rows,
  entered,
  countedHours,
  ...input
}: DayNoticesInput): readonly DayNotice[] {
  const notices = new Map(
    listed
      .flatMap((notice) => listedNotice(notice, input))
      .map((notice) => [notice.auctionId, notice])
  );
  const closings = new Map(rows.map(({ auctionId, closesAt }) => [auctionId, closesAt]));
  for (const mine of myNotices(rows, input.now)) {
    const listedOne = notices.get(mine.auctionId);
    const closesAt = closings.get(mine.auctionId);
    if (listedOne !== undefined)
      notices.set(mine.auctionId, { ...listedOne, bids: mine.bids, result: mine.result });
    else if (closesAt !== undefined) notices.set(mine.auctionId, { ...mine, closesAt });
  }
  const all = [...notices.values()].map((notice) => {
    const known = entered?.get(notice.auctionId);
    return known === undefined
      ? notice
      : { ...notice, bids: mergeBids(notice.bids, bidsOfEntered(known)) };
  });
  const open = all.filter(({ isOpen }) => isOpen);
  const openHours = new Set([...countedHours, ...open.map(({ closesAt }) => hourOf(closesAt))]);
  const closed = all.filter(
    ({ isOpen, bids, closesAt }) =>
      !isOpen &&
      bids.length > 0 &&
      hasClosed(closesAt, input.now) &&
      !openHours.has(hourOf(closesAt))
  );
  return [...open, ...closed].toSorted((left, right) =>
    compareInstants(left.closesAt, right.closesAt)
  );
}

/**
 * 오늘 마감하지 않았는데 오늘 개찰하는 내 공고다. 어제까지 마감했거나 마감 시각을 모른다. 개찰이 이른 것부터다. 마감 시각으로 묶는 시각 줄에는 설 자리가 없다.
 */
export function otherOpenings(
  opening: readonly MyHomeRowWire[],
  closingToday: readonly MyHomeClosingRowWire[],
  now: number
): readonly LineNotice[] {
  const closing = new Set(closingToday.map(({ auctionId }) => auctionId));
  return myNotices(
    opening.filter(({ auctionId }) => !closing.has(auctionId)),
    now
  ).toSorted((left, right) => compareInstants(left.opensAt, right.opensAt));
}

export function hourOf(instant: string): number {
  return kstTimeOf(instantMilliseconds(instant)).hour;
}
