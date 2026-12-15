/**
 * @module 책임: 기관별 장부 공고 묶음을 학교 지난 공고 표시 모델(공고마다 한 줄·사업장마다 넣은 값과 결과·축 눈금·하한율 고르기)과 낙찰
 * 업체 목록으로 옮긴다. 시각 셈(Temporal)은 서버에서 끝내고 브라우저에는 글과 밀리초만 넘긴다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import { eatbidStateOf, ownStateOf } from '@/entities/auction-ledger/utils/ledger-result';
import type { WinnerLineView } from '@/entities/organization-bidders/utils/winners-view';
import type { RowMarkKind } from '@/entities/row-mark/utils/present-row-mark';
import { buildAuctionRoute } from '@/routing/auction';
import {
  formatCount,
  formatPercentPointDelta,
  formatValuePercent,
  formatWon
} from '@/shared/lib/number-format';

import {
  compareDecimal,
  differenceOf
} from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import {
  kstMonthDayShort,
  monthStartMilliseconds,
  monthTicks,
  windowMilliseconds,
  withinMonths
} from '@/app/(workspace)/organizations/[organizationId]/_utils/kst-time';
import type { SchoolAuction } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-auctions';
import type {
  BusinessResult,
  OwnBid,
  PastRow,
  PastView,
  RateChoice,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

/** 하한율 글 `90%`·`87.745%`다. 하한율은 조건 이름이라 값 %의 소수 셋 대신 뜻 있는 자리까지만 쓴다. */
export function floorRateText(value: string): string {
  const [whole = '0', fraction = ''] = value.split('.');
  const kept = fraction.replace(/0+$/, '');
  return `${whole}${kept === '' ? '' : `.${kept}`}%`;
}

function markOf(row: AuctionLedgerRowWire): RowMarkKind | null {
  const own = row.own;
  if (own === null || own.value === null) return null;
  if (own.won) return 'my-win';
  if (own.belowFloor === true) return 'under-floor';
  return own.belowFloor === false ? 'above-floor' : null;
}

function ownBid(row: AuctionLedgerRowWire): OwnBid | null {
  const own = row.own;
  if (own === null) return null;
  const value = own.value?.rate.value ?? null;
  return {
    valueText: value === null ? null : formatValuePercent(value),
    gapPp: value === null || row.floor === null ? null : differenceOf(value, row.floor.rate.value),
    mark: markOf(row),
    below: own.belowFloor === true
  };
}

const OUTCOME = { awarded: 'awarded', failed: 'failed', undetermined: 'unknown' } as const;

function pastRow(
  auction: SchoolAuction,
  names: ReadonlyMap<string, string>,
  asOf: string
): PastRow {
  const { row } = auction;
  const winning = row.outcome.state === 'awarded' ? row.outcome.winning : null;
  const gapPp =
    winning === null || row.floor === null
      ? null
      : differenceOf(winning.rate.value, row.floor.rate.value);
  const own: Record<string, OwnBid> = {};
  const results: Record<string, BusinessResult> = {};
  let winnerMine: string | null = null;
  for (const [businessId, line] of auction.byBusiness) {
    const bid = ownBid(line);
    if (bid !== null) own[businessId] = bid;
    results[businessId] = { own: ownStateOf(line), eatbid: eatbidStateOf(line) };
    if (line.own?.won === true) winnerMine = names.get(businessId) ?? null;
  }
  return {
    auctionId: row.auctionId,
    href: buildAuctionRoute({ auctionId: row.auctionId }),
    at: auction.at,
    dateText: kstMonthDayShort(row.openedAt),
    title: row.title ?? '공고 이름 모름',
    bidNo: row.displayBidNo,
    base: Number(row.baseAmount.amount),
    baseText: formatWon(row.baseAmount.amount.split('.')[0] ?? '0'),
    bidders: row.bidderCount === 0 ? null : row.bidderCount,
    biddersText: row.bidderCount === 0 ? '–' : formatCount(row.bidderCount, '곳'),
    floorRate: row.floorRate?.value ?? null,
    outcome: OUTCOME[row.outcome.state],
    winningText: winning === null ? null : formatValuePercent(winning.rate.value),
    floorText: row.floor === null ? null : formatValuePercent(row.floor.rate.value),
    gapPp,
    gapText: gapPp === null ? null : formatPercentPointDelta(gapPp),
    winnerName: winnerMine ?? row.winner?.name ?? null,
    winnerMine: winnerMine !== null,
    recent: withinMonths(row.openedAt, asOf, 6),
    own,
    results
  };
}

/** 하한율마다 공고 수를 세어 많은 순(같으면 높은 하한율 먼저)으로 둔다. 하한율을 모르는 공고는 고를 칸이 없다. */
function rateChoices(rows: readonly PastRow[]): readonly RateChoice[] {
  const counts = new Map<string, number>();
  for (const row of rows)
    if (row.floorRate !== null) counts.set(row.floorRate, (counts.get(row.floorRate) ?? 0) + 1);
  return [...counts]
    .toSorted(
      ([leftRate, left], [rightRate, right]) => right - left || compareDecimal(rightRate, leftRate)
    )
    .map(([value]) => ({ value, text: floorRateText(value) }));
}

export function presentPast(input: {
  readonly auctions: readonly SchoolAuction[];
  readonly businesses: readonly SchoolBusiness[];
  readonly asOf: string;
  /** 장부 창의 첫 KST 달이다. 1년 축이 이 달 첫날에서 시작해 장부가 센 공고와 축이 같은 창을 본다. */
  readonly fromMonth: string;
}): PastView {
  const names = new Map(input.businesses.map((business) => [business.businessId, business.name]));
  const rows = input.auctions.map((auction) => pastRow(auction, names, input.asOf));
  const year = windowMilliseconds(input.asOf, 12);
  return {
    rows,
    axis: {
      from12m: monthStartMilliseconds(input.fromMonth),
      from6m: windowMilliseconds(input.asOf, 6).from,
      to: year.to,
      ticks: monthTicks(input.asOf, 12)
    },
    rates: rateChoices(rows)
  };
}

/** 낙찰 업체 목록이다. 낙찰 공고마다 한 줄, 최근 개찰이 위다. 업체로 묶지 않는 까닭은 `WinnerLineView`에 있다. */
export function presentWinners(rows: readonly PastRow[]): readonly WinnerLineView[] {
  return rows.flatMap((row) =>
    row.winnerName === null || row.winningText === null
      ? []
      : [
          {
            key: row.auctionId,
            dateText: row.dateText,
            name: row.winnerName,
            mine: row.winnerMine,
            winningText: row.winningText
          }
        ]
  );
}
