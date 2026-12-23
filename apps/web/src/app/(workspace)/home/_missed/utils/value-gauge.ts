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
  /** 같은 줄에 선 이웃 이름표까지의 거리(자 길이의 비율)다. 혼자 서면 null이다. */
  readonly gap: number | null;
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
/** 내 값을 하한·낙찰값에서 이만큼까지만 자 안에 담는다(%p). 자릿수가 빠진 투찰 하나가 나머지 값을 한 점으로 뭉개지 않게 하고, 넘는 값은 끝에 선다. */
const FAR = 4;
const MOST_TICKS = 7;
const STEPS = [0.05, 0.1, 0.2, 0.5, 1, 2] as const;

function ticksOf(low: number, span: number): readonly GaugeTick[] {
  const step = STEPS.find((each) => span / each <= MOST_TICKS) ?? 2;
  const first = Math.ceil((low - 1e-9) / step);
  const last = Math.floor((low + span + 1e-9) / step);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => {
    const value = (first + index) * step;
    return { place: (value - low) / span, text: value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0) };
  });
}

function sidesOf(left: number, right: number): readonly [left: GaugeSide, right: GaugeSide] {
  return right - left >= ROOMY ? ['center', 'center'] : ['left', 'right'];
}

export interface NamedBid {
  readonly businessId: string;
  readonly rate: string;
  readonly result: ValueMethodMissedAuctionWire['mine'][number]['result'];
}

/** 이름을 붙일 내 값 하나다. 사업장이 여럿이면 낙찰값에 가장 가까운 값이 이 공고를 가장 잘 말한다. */
export function namedBid(auction: ValueMethodMissedAuctionWire): NamedBid | undefined {
  const target = Number(auction.winning?.rate.value ?? auction.methodValue.rate.value);
  return auction.mine
    .flatMap(({ businessId, value, result }) =>
      value === null ? [] : [{ businessId, rate: value.rate.value, result }]
    )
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
  const market = [floorRate, winningRate, eatbidRate].filter((rate) => rate !== null).map(Number);
  const mine = bids.map((bid) => Number(bid.rate));
  const low = Math.max(Math.min(...market, ...mine), Math.min(...market) - FAR);
  const high = Math.min(Math.max(...market, ...mine), Math.max(...market) + FAR);
  const span = Math.max(0.3, high - low);
  const placeOf = (rate: string) => Math.min(1, Math.max(0, (Number(rate) - low) / span));

  const labels: GaugeLabel[] = [];
  const named = namedBid(auction);
  if (winningRate !== null) {
    const winning = placeOf(winningRate);
    if (named === undefined) {
      labels.push({
        tone: 'winning',
        place: winning,
        side: 'center',
        gap: null,
        rate: winningRate,
        businessId: null
      });
    } else {
      const own = placeOf(named.rate);
      const mineFirst = own < winning;
      const [left, right] = sidesOf(Math.min(own, winning), Math.max(own, winning));
      const gap = Math.abs(own - winning);
      labels.push(
        {
          tone: 'winning',
          place: winning,
          side: mineFirst ? right : left,
          gap,
          rate: winningRate,
          businessId: null
        },
        {
          tone: 'mine',
          place: own,
          side: mineFirst ? left : right,
          gap,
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
      gap: null,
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
      gap: null,
      rate: eatbidRate,
      businessId: null
    });
  } else {
    const floor = placeOf(floorRate);
    const [left, right] = sidesOf(floor, eatbid);
    const gap = eatbid - floor;
    labels.push(
      { tone: 'floor', place: floor, side: left, gap, rate: floorRate, businessId: null },
      { tone: 'eatbid', place: eatbid, side: right, gap, rate: eatbidRate, businessId: null }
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

/** 응답 금액의 원 아래 글을 뗀다: `5449680.00` → `5449680`. */
export function wholeWon(amount: string): string {
  return amount.split('.')[0] ?? amount;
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
