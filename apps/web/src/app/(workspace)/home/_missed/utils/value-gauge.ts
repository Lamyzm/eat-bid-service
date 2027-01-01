/**
 * @module 책임: 고른 공고의 하한·낙찰·eatbid·내 값을 가로 자 위의 자리와 이름표로 옮긴다. 위에는 낙찰과 내 값, 아래에는 하한과 eatbid를 두고 이웃한 이름표를
 * 서로 바깥으로 펼쳐 겹치지 않게 한다. 내 사업장이 여럿 넣은 공고는 표에 선 사업장에만 이름표를 붙이고 나머지는 점만 둔다. 내 값이 낙찰값이면 낙찰 표지 하나가
 * 둘을 말한다.
 */
import type { ComparedAuction } from './compared-auction';

export type GaugeTone = 'winning' | 'mine' | 'floor' | 'eatbid';
/** 이름표가 표지에서 어느 쪽으로 펼쳐지는가다. */
export type GaugeSide = 'left' | 'center' | 'right';

interface GaugeMark {
  readonly rate: string;
  /** 자 위의 자리(0~1)다. 이름표가 없는 내 값은 이 밖에 있을 수 있고, 그때는 그리는 쪽이 자 끝에 세운다. */
  readonly place: number;
}

/** 점이다. 하한보다 낮은 값은 속을 비워 그린다. */
interface GaugeDot extends GaugeMark {
  readonly isBelowFloor: boolean;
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

export interface GaugeBid extends GaugeDot {
  readonly businessId: string;
}

export interface ValueGauge {
  readonly floor: GaugeMark | null;
  readonly winning: GaugeMark | null;
  readonly eatbid: GaugeDot | null;
  /** 이름표가 붙은 값부터, 그다음은 낙찰값에 가까운 값부터다. 낙찰값인 내 값은 `winning`이 말하므로 없다. */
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

/** 값(%)을 자 위의 자리로 옮기는 함수를 만든다. `nearest`는 이름표가 붙는 내 값이고 없으면 null이다. */
function scaleOf(market: readonly number[], nearest: number | null): (rate: string) => number {
  const [least, most] = [Math.min(...market), Math.max(...market)];
  const reach = Math.max(NARROWEST, most - least) * FAR;
  const low = Math.max(Math.min(least, nearest ?? least), least - reach);
  const high = Math.min(Math.max(most, nearest ?? most), most + reach);
  const span = Math.max(NARROWEST, high - low);
  return (rate) => (Number(rate) - low) / span;
}

function withinRuler<Mark extends GaugeMark>(mark: Mark): Mark {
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

export function valueGauge({
  floor: floorRate,
  winning: winningRate,
  eatbid: eatbidValue,
  mine,
  isMineBelowFloor,
  isMineWinning,
  businessId,
  others
}: Pick<
  ComparedAuction,
  | 'floor'
  | 'winning'
  | 'eatbid'
  | 'mine'
  | 'isMineBelowFloor'
  | 'isMineWinning'
  | 'businessId'
  | 'others'
>): ValueGauge {
  const eatbidRate = eatbidValue?.rate ?? null;
  const named =
    mine === null || isMineWinning
      ? null
      : { businessId, rate: mine, isBelowFloor: isMineBelowFloor };
  const market = [floorRate, winningRate, eatbidRate].filter((rate) => rate !== null);
  // 시장의 값을 하나도 모르는 공고는 내 값이 자의 기준이다.
  const basis = market.length > 0 ? market : [named?.rate ?? others[0]?.rate ?? '0'];
  const placeOf = scaleOf(basis.map(Number), named === null ? null : Number(named.rate));
  const at = (rate: string): GaugeMark => ({ rate, place: placeOf(rate) });
  const dotAt = ({ rate, isBelowFloor }: Pick<GaugeDot, 'rate' | 'isBelowFloor'>): GaugeDot => ({
    ...at(rate),
    isBelowFloor
  });
  const floor = floorRate === null ? null : at(floorRate);
  const winning = winningRate === null ? null : at(winningRate);
  const eatbid = eatbidValue === null ? null : dotAt(eatbidValue);
  const nearest =
    named === null ? null : { ...withinRuler(dotAt(named)), businessId: named.businessId };
  return {
    floor,
    winning,
    eatbid,
    mine: [
      ...(nearest === null ? [] : [nearest]),
      ...others.map((other) => ({ ...dotAt(other), businessId: other.businessId }))
    ],
    labels: [
      ...lineOf(
        winning === null ? null : { ...winning, tone: 'winning', businessId: null },
        nearest === null ? null : { ...nearest, tone: 'mine' }
      ),
      ...lineOf(
        floor === null ? null : { ...floor, tone: 'floor', businessId: null },
        eatbid === null ? null : { ...eatbid, tone: 'eatbid', businessId: null }
      )
    ]
  };
}
