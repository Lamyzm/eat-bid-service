/**
 * @module 책임: 기관별 장부 줄(공고 × 사업장)을 이 학교 지난 낙찰 표시 모델(공고마다 한 줄·조건 표지·사업장 표지·축 눈금)과 낙찰 업체 목록으로
 * 옮긴다. 시각 셈(Temporal)은 서버에서 끝내고 브라우저에는 글과 밀리초만 넘긴다.
 */
import type { AuctionV1Response } from '@eatbid/contracts/api/v1/auctions';
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import type { WinnerLineView } from '@/entities/organization-bidders/utils/winners-view';
import type { RowMarkKind } from '@/entities/row-mark/components/row-mark';
import {
  formatCount,
  formatPercentPointDelta,
  formatValuePercent
} from '@/shared/lib/number-format';

import { moneyText, scaled } from '@/app/(workspace)/auctions/[auctionId]/_utils/base-rate';
import {
  compareDecimal,
  differenceOf
} from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import {
  epochMilliseconds,
  kstMonthDay,
  monthTicks,
  windowMilliseconds,
  withinMonths
} from '@/app/(workspace)/auctions/[auctionId]/_utils/kst-time';
import type { BusinessRef } from '@/app/(workspace)/auctions/[auctionId]/_utils/my-businesses';
import type { PastAwardsView, PastRow } from './past-view';

const WINDOW_MONTHS = 12;

function markOf(row: AuctionLedgerRowWire): RowMarkKind | null {
  const own = row.own;
  if (own === null || own.value === null) return null;
  if (own.won) return 'my-win';
  if (own.belowFloor === true) return 'under-floor';
  return own.belowFloor === false ? 'above-floor' : null;
}

/** 기초금액이 기준의 0.5배~2배(양끝 포함)인가. 서버 지역 점의 `baseAmountNear`와 같은 경계다. */
function near(base: string, reference: string): boolean {
  const value = scaled(base, 2) * BigInt(2);
  const ref = scaled(reference, 2);
  return value >= ref && scaled(base, 2) <= ref * BigInt(2);
}

/** 하한율 글 `90%`·`89.1%`다. 하한율은 조건 이름이라 값 %의 소수 셋 대신 뜻 있는 자리까지만 쓴다. */
export function floorRateText(value: string): string {
  const [whole = '0', fraction = ''] = value.split('.');
  const kept = fraction.replace(/0+$/, '');
  return `${whole}${kept === '' ? '' : `.${kept}`}%`;
}

interface Gathered {
  readonly row: AuctionLedgerRowWire;
  readonly rows: AuctionLedgerRowWire[];
}

function gather(rows: readonly AuctionLedgerRowWire[]): Gathered[] {
  const map = new Map<string, Gathered>();
  for (const row of rows) {
    const entry = map.get(row.auctionId) ?? { row, rows: [] };
    entry.rows.push(row);
    map.set(row.auctionId, entry);
  }
  return [...map.values()];
}

function pastRow(
  entry: Gathered,
  input: PresentPastInput,
  names: ReadonlyMap<string, string>
): PastRow | null {
  const { row } = entry;
  if (row.outcome.state !== 'awarded' || row.outcome.winning === null || row.floor === null)
    return null;
  const winning = row.outcome.winning.rate.value;
  const gapPp = differenceOf(winning, row.floor.rate.value);
  const marks: Record<string, RowMarkKind> = {};
  let winnerMine: string | null = null;
  for (const own of entry.rows) {
    const mark = markOf(own);
    if (mark !== null) marks[own.businessId] = mark;
    if (own.own?.won === true) winnerMine = names.get(own.businessId) ?? null;
  }
  const floorRate = input.auction.terms?.floorRate?.value ?? null;
  return {
    auctionId: row.auctionId,
    at: epochMilliseconds(row.openedAt),
    dateText: kstMonthDay(row.openedAt),
    baseText: moneyText(row.baseAmount.amount),
    floorText: formatValuePercent(row.floor.rate.value),
    winningText: formatValuePercent(winning),
    gapPp,
    gapText: formatPercentPointDelta(gapPp),
    bidderText: formatCount(row.bidderCount, '곳'),
    winnerName: row.winner?.name ?? null,
    winnerMine,
    sameFloorRate:
      floorRate !== null &&
      row.floorRate !== null &&
      compareDecimal(row.floorRate.value, floorRate) === 0,
    nearBase: near(row.baseAmount.amount, input.auction.pricing.baseAmount.amount),
    recent: withinMonths(row.openedAt, input.asOf, 6),
    marks,
    isThis: row.auctionId === input.auction.identity.auctionId
  };
}

/** 기관 이름이다. 공고가 기관을 싣지 못한 드문 경우에도 제목 자리를 비우지 않는다. */
export function schoolNameOf(auction: AuctionV1Response): string {
  return auction.organization?.name ?? '이름 없는 기관';
}

export interface PresentPastInput {
  readonly auction: AuctionV1Response;
  readonly ledgerRows: readonly AuctionLedgerRowWire[];
  readonly businesses: readonly BusinessRef[];
  readonly asOf: string;
  readonly area: PastAwardsView['area'];
  /** 개찰 전에는 이 공고 줄을 빼고, 개찰 뒤에는 `이 공고`로 남긴다. */
  readonly includeThis: boolean;
}

export function presentPast(input: PresentPastInput): PastAwardsView {
  const names = new Map(input.businesses.map((business) => [business.businessId, business.name]));
  const rows = gather(input.ledgerRows)
    .filter(
      (entry) => input.includeThis || entry.row.auctionId !== input.auction.identity.auctionId
    )
    .flatMap((entry) => pastRow(entry, input, names) ?? [])
    .toSorted((left, right) => right.at - left.at || left.auctionId.localeCompare(right.auctionId));
  const floorRate = input.auction.terms?.floorRate?.value ?? null;
  const window = windowMilliseconds(input.asOf, WINDOW_MONTHS);
  return {
    schoolName: schoolNameOf(input.auction),
    rows,
    axis: { ...window, ticks: monthTicks(input.asOf, WINDOW_MONTHS) },
    floorRateText: floorRate === null ? null : floorRateText(floorRate),
    floorRate,
    baseAmount: input.auction.pricing.baseAmount.amount,
    area: input.area,
    organizationId: input.auction.organization?.organizationId ?? null
  };
}

/** 낙찰 업체 목록이다. 많이 딴 업체가 위, 같으면 최근에 딴 업체가 위다. */
export function presentWinners(rows: readonly PastRow[]): readonly WinnerLineView[] {
  const lines = new Map<
    string,
    { name: string; mine: boolean; wins: number; last: number; lastText: string }
  >();
  for (const row of rows) {
    const name = row.winnerMine ?? row.winnerName;
    if (name === null) continue;
    const key = `${row.winnerMine === null ? 'firm' : 'mine'}:${name}`;
    const line = lines.get(key) ?? {
      name,
      mine: row.winnerMine !== null,
      wins: 0,
      last: 0,
      lastText: ''
    };
    line.wins += 1;
    if (row.at > line.last) {
      line.last = row.at;
      line.lastText = row.dateText;
    }
    lines.set(key, line);
  }
  return [...lines.entries()]
    .map(([key, line]) => ({ key, ...line }))
    .toSorted((left, right) => right.wins - left.wins || right.last - left.last)
    .map(({ key, name, mine, wins, lastText }) => ({ key, name, mine, wins, lastText }));
}
