/**
 * @module 책임: 달마다 센 두 낙찰 건수를 처음 달부터 쌓아, 접힌 칸의 곡선과 짚은 달의 숫자가 함께 쓰는 점과 그 점이 설 자리로 만든다. 마지막 점이 1년의 두 총건수다.
 */
import type { MonthFigures } from '@/entities/value-method/utils/month-pairs';
import { formatCount } from '@/shared/lib/number-format';

/** 그달까지 쌓은 수다. */
export interface RisePoint {
  /** `2026-10` 꼴이다. */
  readonly month: string;
  readonly won: number;
  readonly replayWon: number;
  readonly compared: number;
  /** 그달에 비교한 공고가 없으면 펼쳐도 볼 것이 없어 고르지 않는다. */
  readonly isPickable: boolean;
}

export function risePoints(months: readonly MonthFigures[]): readonly RisePoint[] {
  return months.reduce<readonly RisePoint[]>((points, { month, figures }) => {
    const before = points.at(-1);
    return [
      ...points,
      {
        month,
        won: (before?.won ?? 0) + figures.won,
        replayWon: (before?.replayWon ?? 0) + figures.replayWon,
        compared: (before?.compared ?? 0) + figures.compared,
        isPickable: figures.compared > 0
      }
    ];
  }, []);
}

/** 두 곡선이 함께 쓰는 세로 자의 끝이다. 한 건도 낙찰하지 못했어도 0으로 나누지 않는다. */
export function riseMost(points: readonly RisePoint[]): number {
  const last = points.at(-1);
  return Math.max(1, last?.won ?? 0, last?.replayWon ?? 0);
}

/** 그림 위끝에서 잰 점의 자리(%)다. */
export const riseDepth = (count: number, most: number): string =>
  ((1 - count / most) * 100).toFixed(2);

/** 가로세로 100인 네모 안에서 왼쪽 아래 모서리부터 달마다의 점을 잇는 선이다. 첫 `M`은 부르는 쪽이 붙인다. */
export function riseLine(counts: readonly number[], most: number): string {
  return [
    '0 100',
    ...counts.map(
      (count, index) =>
        `${(((index + 1) / counts.length) * 100).toFixed(2)} ${riseDepth(count, most)}`
    )
  ].join('L');
}

/** 어느 쪽 점이 위에 서는가다. 달마다 많은 쪽이 달라 위아래도 바뀐다. 두 수가 같으면 eatbid 값이 위다. */
export function upperSide({ won, replayWon }: RisePoint): 'mine' | 'eatbid' {
  return won > replayWon ? 'mine' : 'eatbid';
}

/** 점 아래에 글을 적을 높이다(자의 몫). 이보다 낮으면 글이 달 이름과 겹친다. */
const ROOM = 0.13;

/** 적은 쪽의 점이 바닥에 붙어 그 아래에 글을 적을 자리가 없는가다. */
export function isLowPoint({ won, replayWon }: RisePoint, most: number): boolean {
  return Math.min(won, replayWon) / most < ROOM;
}

/** 짚지 않았을 때 숫자를 적을 달의 차례다. 석 달마다 적고, 총건수가 서는 끝에 붙은 달은 비운다. */
export function markedSteps(points: readonly RisePoint[]): readonly number[] {
  const most = riseMost(points);
  return points.flatMap((point, index) =>
    (index + 1) % 3 === 0 && points.length - 1 - index >= 2 && !isLowPoint(point, most)
      ? [index]
      : []
  );
}

/** 짚은 달까지 쌓은 수를 어디서 셌는지다. */
export function untilText({ month, compared }: RisePoint): string {
  return `${Number(month.slice(5))}월까지, 비교한 공고 ${formatCount(compared)} 기준`;
}

/** 점 하나를 읽기 도구가 읽을 말이다. */
export function riseText({ month, won, replayWon }: RisePoint): string {
  return `${Number(month.slice(5))}월까지 내 낙찰 ${formatCount(won)}, eatbid 값이었다면 ${formatCount(replayWon)}`;
}
