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

export interface PastPlace {
  readonly y: number;
  /** 축 밖이면 어느 쪽인가다. */
  readonly beyond: 'up' | 'down' | null;
}

export interface PastScale {
  readonly height: number;
  readonly top: number;
  readonly bottom: number;
  readonly offset: boolean;
  readonly ticks: readonly { readonly value: number; readonly y: number; readonly text: string }[];
  /** 하한을 모르는 공고는 하한과 차이를 낼 수 없어 null이다. */
  readonly place: (rate: Rate, round: Round) => PastPlace | null;
}

/** 값이 축에서 서는 수다. */
export function shiftOf(rate: Rate, round: Round, offset: boolean): number | null {
  if (!offset) return rate.at;
  return round.floor === null ? null : rate.at - round.floor.at;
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

export function pastScale(input: {
  readonly rounds: readonly Round[];
  readonly height: number;
  readonly offset?: boolean;
  /** 공고 비교다. 위아래에 `위로 5곳`을 적을 자리를 남긴다. */
  readonly wide?: boolean;
}): PastScale {
  const { rounds, height, offset = false, wide = false } = input;
  const top = wide ? 20 : 12;
  const bottom = wide ? 18 : 10;
  const [low, high] = rangeOf(rounds, offset, wide);
  const { toPixel } = linearScale([high, low], [top, height - bottom]);
  const step = ((high - low) * TICK_SPACE) / (height - top - bottom) > 0.5 ? 1 : 0.5;
  const first = Math.ceil(low / step);
  const ticks = Array.from({ length: Math.max(0, Math.floor(high / step) - first + 1) })
    .map((_, index) => (first + index) * step)
    .map((value) => ({
      value,
      y: toPixel(value),
      text: `${offset && value > 0 ? '+' : ''}${value.toFixed(1).replace('-', '\u2212')}`
    }))
    .filter(({ y }) => y < height - bottom - 4);
  return {
    height,
    top,
    bottom,
    offset,
    ticks,
    place(rate, round) {
      const value = shiftOf(rate, round, offset);
      if (value === null) return null;
      return {
        y: toPixel(Math.max(low, Math.min(high, value))),
        beyond: value > high ? 'up' : value < low ? 'down' : null
      };
    }
  };
}
