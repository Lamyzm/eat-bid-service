/** @module 책임: 점이 지금 보이는 자리에서 새 자리로 옮겨 가는 중간 모습을 셈한다. 중간에 새 자리가 정해지면 그때 보이던 자리에서 이어진다. */
import type { JudgedResult } from '@/app/(workspace)/results/_utils/results';

/** 점의 색이다. `mine`과 `replay`는 하한 위의 내 값과 방식 값이다. */
export type DotLook = 'won' | 'mine' | 'replay' | 'below-floor';

export interface DotTarget {
  readonly auctionId: string;
  /** 하한이 0인 세로 자리(-1~1)다. */
  readonly level: number;
  readonly look: DotLook;
  /** 떠난 자리(내 값)의 빈 동그라미가 보이는 정도(0~1)다. */
  readonly trace: number;
}

export interface MovingDot extends DotTarget {
  readonly from: DotLook;
  /** `from`에서 `look`으로 바뀐 정도(0~1)다. */
  readonly blend: number;
}

export const lookOf = (result: JudgedResult, isMine: boolean): DotLook => {
  if (result !== 'above-floor') return result;
  return isMine ? 'mine' : 'replay';
};

export const settledDot = (target: DotTarget): MovingDot => ({
  ...target,
  from: target.look,
  blend: 1
});

/** 지금 보이는 점에서 출발할 때의 점이다. 색은 더 많이 보이던 쪽에서 이어진다. */
export function departing(shown: MovingDot | undefined, target: DotTarget): MovingDot {
  if (shown === undefined) return settledDot(target);
  const from = shown.blend > 0.5 ? shown.look : shown.from;
  return { ...shown, from, look: target.look, blend: from === target.look ? 1 : 0 };
}

const mix = (from: number, to: number, share: number) => from * (1 - share) + to * share;

export function between(start: MovingDot, target: DotTarget, share: number): MovingDot {
  return {
    auctionId: target.auctionId,
    level: mix(start.level, target.level, share),
    trace: mix(start.trace, target.trace, share),
    from: start.from,
    look: target.look,
    blend: mix(start.blend, 1, share)
  };
}

export const isMoving = (start: MovingDot, target: DotTarget) =>
  start.level !== target.level || start.trace !== target.trace || start.blend !== 1;

/** 빨리 떠나 천천히 닿는다. */
export const easeOut = (share: number) => 1 - (1 - share) ** 3;
