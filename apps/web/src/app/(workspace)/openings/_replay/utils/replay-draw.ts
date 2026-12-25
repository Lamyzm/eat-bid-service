/**
 * @module 책임: 예비가격 후보를 번호 칸의 재료로 바꾼다. 뽑힌 번호는 원천의 표시를 쓰고, 업체들이 고른 수로 다시 셈하지 않는다(ADR 0134 결정 1).
 */
import type { AuctionRosterV1Response } from '@/api/auctions';

import { toWon, wonText, type Won } from './won';

type Draw = NonNullable<AuctionRosterV1Response['draw']>;
type Candidate = Extract<Draw, { state: 'observed' }>['candidates'][number];

export interface Ball {
  readonly label: string;
  readonly won: Won;
  /** 원을 뗀 금액이다. 번호 칸에 열로 선다. */
  readonly amount: string;
  readonly drawn: boolean;
}

export interface ReplayDraw {
  readonly balls: readonly Ball[];
  /** 뽑힌 번호의 자리다. 번호가 작은 것부터다. */
  readonly drawn: readonly number[];
  /** 원천 번호를 공의 자리로 바꾼다. 후보에 없는 번호는 뺀다. */
  readonly picksOf: (numbers: readonly string[]) => readonly number[];
}

/** 뽑힌 표시가 하나도 없으면 어느 번호가 예정가격이 됐는지 보일 수 없어 null이다. */
export function replayDraw(candidates: readonly Candidate[]): ReplayDraw | null {
  const sorted = candidates.toSorted(
    (left, right) => Number(left.sequence) - Number(right.sequence)
  );
  const balls = sorted.map(({ sequence, amount, selected }): Ball => {
    const won = toWon(amount.amount);
    return {
      label: String(Number(sequence)),
      won,
      amount: wonText(won).replace('원', ''),
      drawn: selected === true
    };
  });
  const drawn = balls.flatMap((ball, index) => (ball.drawn ? [index] : []));
  if (drawn.length === 0) return null;
  const places = new Map(sorted.map(({ sequence }, index) => [Number(sequence), index]));
  return {
    balls,
    drawn,
    picksOf: (numbers) =>
      numbers.flatMap((number) => {
        const place = places.get(Number(number));
        return place === undefined ? [] : [place];
      })
  };
}
