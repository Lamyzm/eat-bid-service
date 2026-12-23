/**
 * @module 책임: 고른 공고의 하한·낙찰·eatbid·내 값을 가로 자 위의 자리와 이름표로 옮기고, 하한·낙찰값과의 차이 문장에 쓸 숫자를 낸다. eatbid 값은 늘 하한과
 * 낙찰값 사이이므로 위에는 낙찰과 내 값, 아래에는 하한과 eatbid를 두고 이웃한 이름표를 서로 바깥으로 펼쳐 겹치지 않게 한다.
 */
import type { ValueMethodMissedAuctionWire } from '@eatbid/contracts/api/v1/me';

import { compareDecimals, decimalDifference } from '@/shared/lib/decimal-sum';

export type GaugeTone = 'winning' | 'mine' | 'floor' | 'eatbid';
/** 이름표가 표지에서 어느 쪽으로 펼쳐지는가다. */
export type GaugeSide = 'left' | 'center' | 'right';

export interface GaugeLabel {
  readonly tone: GaugeTone;
  /** 자 위의 자리(0~1)다. */
  readonly place: number;
  readonly side: GaugeSide;
  readonly rate: string;
  /** 내 값이면 그 사업장이다. */
  readonly businessId: string | null;
}

export interface GaugeTick {
  readonly place: number;
  readonly text: string;
}

export interface ValueGauge {
  readonly floor: number | null;
  readonly winning: number | null;
  readonly eatbid: number;
  readonly mine: readonly { readonly businessId: string; readonly place: number }[];
  readonly labels: readonly GaugeLabel[];
  readonly ticks: readonly GaugeTick[];
}

/** 두 이름표를 표지 가운데에 세워도 닿지 않는 거리다(자 길이의 비율). */
const ROOMY = 0.42;

function tickStep(span: number): number {
  if (span > 4) return 1;
  if (span > 1.8) return 0.5;
  if (span > 0.8) return 0.2;
  return span > 0.35 ? 0.1 : 0.05;
}

function ticksOf(low: number, span: number): readonly GaugeTick[] {
  const step = tickStep(span);
  const first = Math.ceil((low - 1e-9) / step);
  const last = Math.floor((low + span + 1e-9) / step);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => {
    const value = (first + index) * step;
    return { place: (value - low) / span, text: value.toFixed(step < 0.1 ? 2 : 1) };
  });
}

function sidesOf(left: number, right: number): readonly [left: GaugeSide, right: GaugeSide] {
  return right - left >= ROOMY ? ['center', 'center'] : ['left', 'right'];
}

/** 이름을 붙일 내 값 하나다. 사업장이 여럿이면 낙찰값에 가장 가까운 값이 이 공고를 가장 잘 말한다. */
function namedBid(auction: ValueMethodMissedAuctionWire) {
  const target = Number(auction.winning?.rate.value ?? auction.methodValue.rate.value);
  return auction.mine
    .flatMap((bid) => (bid.value === null ? [] : [{ ...bid, rate: bid.value.rate.value }]))
    .toSorted(
      (left, right) =>
        Math.abs(Number(left.rate) - target) - Math.abs(Number(right.rate) - target) ||
        compareDecimals(left.rate, right.rate)
    )[0];
}

export function valueGauge(auction: ValueMethodMissedAuctionWire): ValueGauge {
  const floorRate = auction.floor?.rate.value ?? null;
  const winningRate = auction.winning?.rate.value ?? null;
  const eatbidRate = auction.methodValue.rate.value;
  const bids = auction.mine.flatMap((bid) =>
    bid.value === null ? [] : [{ businessId: bid.businessId, rate: bid.value.rate.value }]
  );
  const values = [floorRate, winningRate, eatbidRate, ...bids.map((bid) => bid.rate)]
    .filter((rate) => rate !== null)
    .map(Number);
  const low = Math.min(...values);
  const span = Math.max(0.3, Math.max(...values) - low);
  const placeOf = (rate: string) => (Number(rate) - low) / span;

  const labels: GaugeLabel[] = [];
  const named = namedBid(auction);
  if (winningRate !== null) {
    const winning = placeOf(winningRate);
    if (named === undefined) {
      labels.push({
        tone: 'winning',
        place: winning,
        side: 'center',
        rate: winningRate,
        businessId: null
      });
    } else {
      const mine = placeOf(named.rate);
      const mineFirst = mine < winning;
      const [left, right] = sidesOf(Math.min(mine, winning), Math.max(mine, winning));
      labels.push(
        {
          tone: 'winning',
          place: winning,
          side: mineFirst ? right : left,
          rate: winningRate,
          businessId: null
        },
        {
          tone: 'mine',
          place: mine,
          side: mineFirst ? left : right,
          rate: named.rate,
          businessId: named.businessId
        }
      );
    }
  } else if (named !== undefined) {
    labels.push({
      tone: 'mine',
      place: placeOf(named.rate),
      side: 'center',
      rate: named.rate,
      businessId: named.businessId
    });
  }
  const eatbid = placeOf(eatbidRate);
  if (floorRate === null) {
    labels.push({
      tone: 'eatbid',
      place: eatbid,
      side: 'center',
      rate: eatbidRate,
      businessId: null
    });
  } else {
    const floor = placeOf(floorRate);
    const [left, right] = sidesOf(floor, eatbid);
    labels.push(
      { tone: 'floor', place: floor, side: left, rate: floorRate, businessId: null },
      { tone: 'eatbid', place: eatbid, side: right, rate: eatbidRate, businessId: null }
    );
  }
  return {
    floor: floorRate === null ? null : placeOf(floorRate),
    winning: winningRate === null ? null : placeOf(winningRate),
    eatbid,
    mine: bids.map((bid) => ({ businessId: bid.businessId, place: placeOf(bid.rate) })),
    labels,
    ticks: ticksOf(low, span)
  };
}

/** 하한보다 얼마나 높고 낙찰값보다 얼마나 낮은 값인가다(%p, 부호 없음). 견줄 값을 모르면 null이다. */
export interface ValueGaps {
  readonly aboveFloor: string | null;
  readonly belowWinning: string | null;
}

export function valueGaps(auction: ValueMethodMissedAuctionWire): ValueGaps {
  const value = auction.methodValue.rate.value;
  return {
    aboveFloor: auction.floor === null ? null : decimalDifference(value, auction.floor.rate.value),
    belowWinning:
      auction.winning === null ? null : decimalDifference(auction.winning.rate.value, value)
  };
}
