/**
 * @module 책임: 오른쪽 명단에 무엇을 어떤 차례로 적을지 정한다. 재생하는 동안은 최근에 넣은 업체가 맨 위이고, 낙찰이 나오면 금액이 낮은 순서로 하한 구분선과
 * eatbid 추천을 제자리에 넣는다(PDR-0040 결정 11).
 */
import { formatCount } from '@/shared/lib/number-format';

import type { Replay, ReplayBid } from './replay-model';
import { placedBids, SINK, type Timeline } from './timeline';

export type RosterLine =
  | {
      readonly kind: 'bid';
      readonly bid: ReplayBid;
      /** 순위 칸의 글이다. 재생하는 동안은 넣은 차례이고, 하한미달과 철회는 비운다. */
      readonly place: string;
    }
  | { readonly kind: 'recommended'; readonly rate: string; readonly wins: boolean }
  | { readonly kind: 'floor'; readonly text: string }
  | { readonly kind: 'withdrawn'; readonly text: string };

/** 명단이 지금 보일 모습이다. 이 값이 같으면 다시 그리지 않는다. */
export type RosterMoment =
  | { readonly kind: 'counting'; readonly placed: number }
  | { readonly kind: 'placed'; readonly dimmed: boolean }
  | { readonly kind: 'result' };

/** 하한미달 업체의 행이 옅어지는 것은 그림의 점이 반쯤 가라앉은 때다. */
const DIM_LAG = SINK / 2;

export function rosterMomentAt(timeline: Timeline, bidCount: number, time: number): RosterMoment {
  if (time >= (timeline.awarded ? timeline.roster : timeline.drawRests)) return { kind: 'result' };
  if (time < timeline.bidsPlaced)
    return { kind: 'counting', placed: placedBids(timeline, bidCount, time) };
  return { kind: 'placed', dimmed: time >= timeline.belowFloor + DIM_LAG };
}

export const sameRosterMoment = (left: RosterMoment, right: RosterMoment): boolean =>
  left.kind === right.kind &&
  (left.kind !== 'counting' || (right.kind === 'counting' && left.placed === right.placed)) &&
  (left.kind !== 'placed' || (right.kind === 'placed' && left.dimmed === right.dimmed));

/** 최근에 넣은 업체부터다. @param most 세는 동안에는 보이는 만큼만 그린다. */
export function recentLines(
  { bids }: Replay,
  placed: number,
  most = Number.POSITIVE_INFINITY
): readonly RosterLine[] {
  return bids
    .slice(Math.max(0, placed - most), placed)
    .toReversed()
    .map((bid) => ({ kind: 'bid', bid, place: String(bid.turn + 1) }));
}

export function resultLines(replay: Replay): readonly RosterLine[] {
  const { byAmount, withdrawn, floor, recommended } = replay;
  const below = byAmount.filter(({ belowFloor }) => belowFloor);
  const above = byAmount.filter(({ belowFloor }) => !belowFloor);
  const own: RosterLine | null =
    recommended === null
      ? null
      : { kind: 'recommended', rate: recommended.text, wins: recommended.wins };
  const underFloor = recommended !== null && recommended.won < floor.won;
  return [
    ...withRecommended(below, underFloor ? own : null, replay),
    { kind: 'floor', text: `하한 ${floor.rate.text}` },
    ...withRecommended(above, underFloor ? null : own, replay),
    ...(withdrawn.length === 0
      ? []
      : [
          {
            kind: 'withdrawn',
            text: `철회 ${formatCount(withdrawn.length, '곳')}`
          } as const,
          ...withdrawn.map((bid) => ({ kind: 'bid', bid, place: '' }) as const)
        ])
  ];
}

/** 추천은 그 금액보다 낮은 업체의 다음 자리에 선다. */
function withRecommended(
  bids: readonly ReplayBid[],
  own: RosterLine | null,
  { recommended }: Replay
): readonly RosterLine[] {
  const lines = bids.map((bid): RosterLine => ({ kind: 'bid', bid, place: placeOf(bid) }));
  if (own === null || recommended === null) return lines;
  const at = bids.findIndex(({ won }) => won !== null && won >= recommended.won);
  return at < 0 ? [...lines, own] : lines.toSpliced(at, 0, own);
}

const placeOf = ({ rank, belowFloor, awarded }: ReplayBid): string =>
  rank !== null && (!belowFloor || awarded) ? String(rank) : '';
