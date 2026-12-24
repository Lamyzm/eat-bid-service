/**
 * @module 책임: 고른 공고의 하한·낙찰·eatbid·내 값을 가로 자 위의 자리와 이름표로 옮긴다. eatbid 값은 늘 하한과 낙찰값 사이이므로 위에는 낙찰과 내 값,
 * 아래에는 하한과 eatbid를 두고 이웃한 이름표를 서로 바깥으로 펼쳐 겹치지 않게 한다. 내 사업장이 여럿 넣은 공고는 낙찰값에 가장 가까운 곳에만 이름표를
 * 붙이고 나머지는 점만 둔다.
 */
import type { ValueMethodMissedAuctionWire } from '@eatbid/contracts/api/v1/me';

import { compareDecimals } from '@/shared/lib/decimal-sum';

export type GaugeTone = 'winning' | 'mine' | 'floor' | 'eatbid';
/** 이름표가 표지에서 어느 쪽으로 펼쳐지는가다. */
export type GaugeSide = 'left' | 'center' | 'right';

interface GaugeMark {
  readonly rate: string;
  /** 자 위의 자리(0~1)다. 이름표가 없는 내 값은 이 밖에 있을 수 있고, 그때는 그리는 쪽이 자 끝에 세운다. */
  readonly place: number;
}

export interface GaugeLabel extends GaugeMark {
  readonly tone: GaugeTone;
  readonly side: GaugeSide;
  /** 같은 줄에 선 이웃 이름표까지의 거리(자 길이의 비율)다. 혼자 서면 null이다. */
  readonly gap: number | null;
  /** 내 값이면 그 사업장이다. */
  readonly businessId: string | null;
}

/** 자 위의 점과 이름표를 부르는 이름이다. 내 값이면 어느 사업장인지 함께 받는다. */
export type NameOfTone = (tone: GaugeTone, businessId: string | null) => string;

export interface GaugeBid extends GaugeMark {
  readonly businessId: string;
}

export interface ValueGauge {
  readonly floor: GaugeMark | null;
  readonly winning: GaugeMark | null;
  readonly eatbid: GaugeMark;
  /** 낙찰값에 가까운 값부터다. */
  readonly mine: readonly GaugeBid[];
  readonly labels: readonly GaugeLabel[];
}

/** 두 이름표를 표지 가운데에 세워도 닿지 않는 거리다(자 길이의 비율). */
const ROOMY = 0.42;
/**
 * 하한에서 낙찰값까지의 폭을 1로 볼 때 가장 가까운 내 값을 그 바깥 이만큼까지만 자 안에 담는다. 멀리 넣은 값이 하한·eatbid·낙찰값을 한 점으로 뭉개지 않게
 * 하고, 넘는 값은 끝에 선다. 값은 이름표가 말한다.
 */
const FAR = 4;
/** 하한과 낙찰값이 거의 붙은 공고에서 자가 한없이 확대되지 않게 하는 가장 좁은 폭이다(%p). */
const NARROWEST = 0.1;

function sidesOf(left: number, right: number): readonly [left: GaugeSide, right: GaugeSide] {
  return right - left >= ROOMY ? ['center', 'center'] : ['left', 'right'];
}

export interface NamedBid {
  readonly businessId: string;
  readonly rate: string;
}

/** 내가 넣은 값을 낙찰값에 가까운 차례로 낸다. 사업장이 여럿이면 가장 가까운 값이 이 공고를 가장 잘 말한다. */
function nearestBids(auction: ValueMethodMissedAuctionWire): readonly NamedBid[] {
  const target = Number(auction.winning?.rate.value ?? auction.methodValue.rate.value);
  return auction.mine
    .flatMap(({ businessId, value }) =>
      value === null ? [] : [{ businessId, rate: value.rate.value }]
    )
    .toSorted(
      (left, right) =>
        Math.abs(Number(left.rate) - target) - Math.abs(Number(right.rate) - target) ||
        compareDecimals(left.rate, right.rate)
    );
}

/** 이름표와 표 한 칸에 쓸 내 값 하나다. */
export function namedBid(auction: ValueMethodMissedAuctionWire): NamedBid | undefined {
  return nearestBids(auction)[0];
}

/** 값(%)을 자 위의 자리로 옮기는 함수를 만든다. `nearest`는 이름표가 붙는 내 값이고 없으면 null이다. */
function scaleOf(market: readonly number[], nearest: number | null): (rate: string) => number {
  const [least, most] = [Math.min(...market), Math.max(...market)];
  const reach = Math.max(NARROWEST, most - least) * FAR;
  const low = Math.max(Math.min(least, nearest ?? least), least - reach);
  const high = Math.min(Math.max(most, nearest ?? most), most + reach);
  const span = Math.max(NARROWEST, high - low);
  return (rate) => (Number(rate) - low) / span;
}

function withinRuler(mark: GaugeMark): GaugeMark {
  return { ...mark, place: Math.min(1, Math.max(0, mark.place)) };
}

type Placed = Pick<GaugeLabel, 'tone' | 'rate' | 'place' | 'businessId'>;

/** 한 줄에 선 이름표들이다. 둘이면 낮은 값이 왼쪽, 높은 값이 오른쪽으로 펼쳐진다. */
function lineOf(...placed: readonly (Placed | null)[]): readonly GaugeLabel[] {
  const [left, right] = placed
    .filter((label) => label !== null)
    .toSorted((one, other) => one.place - other.place);
  if (left === undefined) return [];
  if (right === undefined) return [{ ...left, side: 'center', gap: null }];
  const gap = right.place - left.place;
  const [leftSide, rightSide] = sidesOf(left.place, right.place);
  return [
    { ...left, side: leftSide, gap },
    { ...right, side: rightSide, gap }
  ];
}

export function valueGauge(auction: ValueMethodMissedAuctionWire): ValueGauge {
  const floorRate = auction.floor?.rate.value ?? null;
  const winningRate = auction.winning?.rate.value ?? null;
  const eatbidRate = auction.methodValue.rate.value;
  const [first, ...others] = nearestBids(auction);
  const placeOf = scaleOf(
    [floorRate, winningRate, eatbidRate].filter((rate) => rate !== null).map(Number),
    first === undefined ? null : Number(first.rate)
  );
  const at = (rate: string): GaugeMark => ({ rate, place: placeOf(rate) });
  const floor = floorRate === null ? null : at(floorRate);
  const winning = winningRate === null ? null : at(winningRate);
  const eatbid = at(eatbidRate);
  const nearest =
    first === undefined ? null : { businessId: first.businessId, ...withinRuler(at(first.rate)) };
  return {
    floor,
    winning,
    eatbid,
    mine: [
      ...(nearest === null ? [] : [nearest]),
      ...others.map(({ businessId, rate }) => ({ businessId, ...at(rate) }))
    ],
    labels: [
      ...lineOf(
        winning === null ? null : { ...winning, tone: 'winning', businessId: null },
        nearest === null ? null : { ...nearest, tone: 'mine' }
      ),
      ...lineOf(floor === null ? null : { ...floor, tone: 'floor', businessId: null }, {
        ...eatbid,
        tone: 'eatbid',
        businessId: null
      })
    ]
  };
}

/** 응답 금액의 원 아래 글을 뗀다: `5449680.00` → `5449680`. */
export function wholeWon(amount: string): string {
  return amount.split('.')[0] ?? amount;
}
