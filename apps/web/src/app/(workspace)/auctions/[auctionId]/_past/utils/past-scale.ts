/**
 * @module 책임: 지난 낙찰 그림의 세로축을 정한다 — 보이는 공고에서 고른 범위, 눈금, 값을 픽셀로 옮기는 셈. `하한과 차이` 보기에서는 공고마다의 하한이 0이다. 축을
 * 벗어난 값은 버리지 않고 어느 쪽 밖인지 함께 준다.
 */
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { linearScale } from '@/shared/ui/plot/scale';

/** 펼친 그림이 줄어드는 끝이다. 낮은 창에서도 아래 값 표의 줄이 다 보이고, 축과 그림과 값표가 같은 값을 써야 줄이 맞는다. */
export const PAST_PLOT_HEIGHT = 160;
/** 하한 아래로 보이는 폭(%p)이다. 하한미달 점이 선다. */
const BELOW_FLOOR = 0.55;
const ABOVE_WIN = 0.75;
/** 하한과 차이 보기의 기본 폭(%p)이다. */
const OFFSET_LOW = -1.15;
const OFFSET_HIGH = 2.3;
/** 유난히 높은 낙찰 하나가 축을 늘리면 나머지가 눌린다. 공고가 이만큼 있으면 위쪽 한 건은 세모로 보낸다. */
const TRIM_FROM = 8;
/** 공고 비교는 업체마다 점을 세우므로 명단의 이 비율까지 축에 담는다. */
const CROWD_SHARE = 0.92;
const TICK_SPACE = 34;
/** 이번 값과 축 끝 사이에 남기는 폭(%p)이다. */
const NOW_ROOM = 0.2;
/** 1%p가 이보다 낮게(px) 눌리면 달마다의 차이가 보이지 않는다. 하한율이 다른 공고 때문에 눌렸다면 그 공고를 축 밖으로 보낸다. */
const FLAT = 40;
/** 축 밖의 값을 세모 곁에 적는 한 줄의 높이다. 첫 줄은 그림 위 여백을 나눠 쓴다. */
export const BEYOND_LINE = 13;
/** 숫자를 적고도 그림에 남아야 하는 높이다. 이보다 낮으면 세모만 남긴다. */
const LEAST_INNER = 48;

interface ToldLine {
  readonly key: string;
  readonly rateOf: (round: Round) => Rate | null;
}

/** 축 밖이라 숫자로 적는 값이다. `inside`는 아래로 벗어났지만 그림 안 빈 칸에 적는 값이다. */
export interface BeyondValue {
  readonly key: string;
  readonly rate: Rate;
  readonly spot: 'above' | 'below' | 'inside';
}

export interface PastPlace {
  readonly y: number;
  /** 축 밖이면 어느 쪽인가다. */
  readonly beyond: 'up' | 'down' | null;
}

/** 세로축의 눈금 하나다. */
export interface AxisTick {
  readonly value: number;
  readonly y: number;
  readonly text: string;
}

export interface PastScale {
  readonly height: number;
  readonly top: number;
  readonly bottom: number;
  readonly offset: boolean;
  readonly ticks: readonly AxisTick[];
  /** 하한을 모르는 공고는 하한과 차이를 낼 수 없어 null이다. */
  readonly place: (rate: Rate, round: Round) => PastPlace | null;
  /** 명단이 나오기 전 이번 값의 자리다. 하한을 몰라 하한과 차이 보기에서는 null이다. */
  readonly placeNow: (rate: Rate) => PastPlace | null;
  /** 세모 곁에 숫자로 적을 값이다. 아래에 값 표가 있거나 그림이 낮아 적을 자리가 없으면 비어 있다. */
  readonly beyondOf: (round: Round) => readonly BeyondValue[];
}

/** 좁은 칸의 눈금 글이다. `89.5`가 설 자리가 없어 정수만 적는다. */
export function wholeTicks(ticks: PastScale['ticks']): PastScale['ticks'] {
  return ticks
    .filter(({ value }) => Number.isInteger(value))
    .map((tick) => ({ ...tick, text: String(tick.value) }));
}

/** 눈금 사이가 좁으면 정수에만 긋는다. 하한과의 차이 보기에서는 부호를 붙인다. */
export function axisTicks(input: {
  readonly low: number;
  readonly high: number;
  readonly offset: boolean;
  readonly toPixel: (value: number) => number;
  /** 축이 차지한 높이다. */
  readonly room: number;
}): readonly AxisTick[] {
  const { low, high, offset, toPixel, room } = input;
  const step = ((high - low) * TICK_SPACE) / room > 0.5 ? 1 : 0.5;
  const first = Math.ceil(low / step);
  return Array.from({ length: Math.max(0, Math.floor(high / step) - first + 1) })
    .map((_, index) => (first + index) * step)
    .map((value) => ({
      value,
      y: toPixel(value),
      text: `${offset && value > 0 ? '+' : ''}${value.toFixed(1).replace('-', '\u2212')}`
    }));
}

/** 값이 축에서 서는 수다. */
export function shiftOf(rate: Rate, round: Pick<Round, 'floor'>, offset: boolean): number | null {
  if (!offset) return rate.at;
  return round.floor === null ? null : rate.at - round.floor.at;
}

export function commonest<Value>(values: readonly Value[]): Value | null {
  const counts = new Map<Value, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].toSorted((left, right) => right[1] - left[1])[0]?.[0] ?? null;
}

function shifted(rounds: readonly Round[], offset: boolean, pick: (round: Round) => Rate | null) {
  return rounds
    .flatMap((round) => {
      const rate = pick(round);
      const value = rate === null ? null : shiftOf(rate, round, offset);
      return value === null ? [] : [value];
    })
    .toSorted((left, right) => left - right);
}

function crowdTop(round: Round, offset: boolean): number {
  const values = (round.points ?? [])
    .flatMap(({ rate }) => shiftOf(rate, round, offset) ?? [])
    .toSorted((left, right) => left - right);
  return values[Math.floor(values.length * CROWD_SHARE)] ?? Number.NEGATIVE_INFINITY;
}

/** 가장 많은 하한율의 공고만 고른다. 값표가 말하는 마지막 공고의 하한율이 다르면 모두 남긴다. */
function usualRounds(rounds: readonly Round[], basis: readonly Round[]): readonly Round[] {
  const usual = commonest(basis.map(({ floorRate }) => floorRate));
  if (usual === null || rounds.at(-1)?.floorRate !== usual) return rounds;
  return rounds.filter(({ floorRate }) => floorRate === usual || floorRate === null);
}

function rangeOf(
  rounds: readonly Round[],
  offset: boolean,
  wide: boolean
): readonly [number, number] {
  const floors = shifted(rounds, offset, ({ floor }) => floor);
  const wins = shifted(rounds, offset, ({ win }) => win?.rate ?? null);
  const lowest = Math.min(...floors, ...wins);
  const highest = wins.at(-1) ?? floors.at(-1) ?? Number.NEGATIVE_INFINITY;
  if (!Number.isFinite(lowest) || !Number.isFinite(highest)) return [88, 92];
  const trimmed =
    wide || wins.length < TRIM_FROM
      ? highest
      : Math.min(highest, (wins[Math.floor(wins.length * 0.9)] ?? highest) + 1);
  const crowd = wide ? Math.max(...rounds.map((round) => crowdTop(round, offset))) + 0.1 : -100;
  return offset
    ? [OFFSET_LOW, Math.max(OFFSET_HIGH, crowd)]
    : [lowest - BELOW_FLOOR, Math.max(trimmed + ABOVE_WIN, crowd)];
}

/** 이번 값이 끝에 붙지 않게 조금 더 담는다. */
function widened(
  [low, high]: readonly [number, number],
  also: readonly Rate[]
): readonly [number, number] {
  const values = also.map(({ at }) => at);
  return [
    Math.min(low, ...values.map((value) => value - NOW_ROOM)),
    Math.max(high, ...values.map((value) => value + NOW_ROOM))
  ];
}

/** 실제 낙찰은 그림 아래 달마다 적혀 있어 다시 적지 않는다. 하한까지 축 아래인 공고는 칸이 비어 있어 세모 위에 적는다. */
function outsideOf(
  round: Round,
  told: readonly ToldLine[],
  offset: boolean,
  [low, high]: readonly [number, number]
): readonly BeyondValue[] {
  const floor = round.floor === null ? null : shiftOf(round.floor, round, offset);
  return told.flatMap(({ key, rateOf }): BeyondValue[] => {
    const rate = key === 'won' ? null : rateOf(round);
    const value = rate === null ? null : shiftOf(rate, round, offset);
    if (rate === null || value === null || (value >= low && value <= high)) return [];
    const spot = value > high ? 'above' : floor !== null && floor < low ? 'inside' : 'below';
    return [{ key, rate, spot }];
  });
}

/** 한 공고에서 그림의 한쪽 밖에 적을 값이 가장 많은 수다. */
function mostOutside(found: readonly (readonly BeyondValue[])[], where: BeyondValue['spot']) {
  return Math.max(0, ...found.map((values) => values.filter(({ spot }) => spot === where).length));
}

export function pastScale(input: {
  readonly rounds: readonly Round[];
  /** 흔한 하한율을 고를 공고다. 하한율 표지와 같은 공고에서 골라야 축과 표지가 같은 하한율을 따른다. */
  readonly basis?: readonly Round[];
  readonly height: number;
  readonly offset?: boolean;
  /** 공고 비교다. 위아래에 `위로 5곳`을 적을 자리를 남긴다. */
  readonly wide?: boolean;
  /** 아래에 표가 없는 그림이 세우는 줄이다. 축 밖의 값을 세모 곁에 적을 자리를 남긴다. */
  readonly told?: readonly ToldLine[];
  /** 지난 공고와 함께 축에 담을 이번 값이다. */
  readonly also?: readonly Rate[];
}): PastScale {
  const { rounds, height, offset = false, wide = false, told = [], also = [] } = input;
  const full = widened(rangeOf(rounds, offset, wide), offset ? [] : also);
  const flat = !wide && !offset && height / (full[1] - full[0]) < FLAT;
  const range = flat
    ? widened(rangeOf(usualRounds(rounds, input.basis ?? rounds), offset, wide), also)
    : full;
  const [low, high] = range;
  const found = rounds.map((round) => outsideOf(round, told, offset, range));
  const above = mostOutside(found, 'above');
  const below = mostOutside(found, 'below');
  const plain = wide ? { top: 20, bottom: 18 } : { top: 12, bottom: 10 };
  const wanted = {
    top: plain.top + (above === 0 ? 0 : above * BEYOND_LINE - 6),
    bottom: plain.bottom + below * BEYOND_LINE
  };
  const roomy = height - wanted.top - wanted.bottom >= LEAST_INNER;
  const { top, bottom } = roomy ? wanted : plain;
  // 그림이 아무리 낮아도 높은 값이 위에 선다.
  const { toPixel } = linearScale([high, low], [top, Math.max(top + 1, height - bottom)]);
  const placed = (value: number): PastPlace => ({
    y: toPixel(Math.max(low, Math.min(high, value))),
    beyond: value > high ? 'up' : value < low ? 'down' : null
  });
  const ticks = axisTicks({ low, high, offset, toPixel, room: height - top - bottom }).filter(
    ({ y }) => y < height - bottom - 4
  );
  return {
    height,
    top,
    bottom,
    offset,
    ticks,
    beyondOf: (round) => (roomy ? outsideOf(round, told, offset, range) : []),
    place(rate, round) {
      const value = shiftOf(rate, round, offset);
      return value === null ? null : placed(value);
    },
    placeNow: ({ at }) => (offset ? null : placed(at))
  };
}
