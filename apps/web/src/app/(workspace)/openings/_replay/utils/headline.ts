/**
 * @module 책임: 그림 위의 큰 글씨와 옆의 작은 글씨를 정한다. 단계마다 지금 바뀌는 것을 말하고, 낙찰이 나오면 얼마 차이였는지를 말한다(PDR-0040 결정 9·10).
 */
import { dateText, kstDayOf, timeText } from '@/shared/lib/kst-text';
import { formatCount } from '@/shared/lib/number-format';

import type { Replay, ReplayBid } from './replay-model';
import { placedBids, type Timeline } from './timeline';
import { wonGap, wonText } from './won';

export interface HeadlinePart {
  readonly text: string;
  readonly tone: 'plain' | 'soft' | 'mine' | 'award';
  readonly size: 'big' | 'medium' | 'small';
  /** 자리가 모자라면 끝을 줄여도 되는 이름이다. 뒤에 붙은 말은 남긴다. */
  readonly name?: { readonly firm: string; readonly tail: string };
}

export interface Headline {
  readonly parts: readonly HeadlinePart[];
  /** 바로 앞 글에서 바뀐 시각이다. 이때부터 잠깐 나타난다. */
  readonly since: number;
  /** 이 시각이 되기 전에 사라진다. 이어질 글이 없으면 null이다. */
  readonly until: number | null;
}

/** 번호 하나가 밝아지는 간격이다. */
export const BALL_STEP = 400;
export const BALL_LEAD = 150;

export const momentText = (instant: string): string =>
  `${dateText(kstDayOf(instant))} ${timeText(instant)}`;

export function headlineAt(replay: Replay, timeline: Timeline, time: number): Headline {
  const { bids, draw, floor, winner } = replay;
  if (time < timeline.bidsPlaced) return steady(counting(replay, timeline, time));
  const drawTalks = timeline.drawStart + BALL_LEAD;
  if (time < drawTalks || (draw === null && time < timeline.planned))
    return steady([big(`참여 ${formatCount(bids.length, '곳')}`)]);
  if (draw !== null && time < timeline.planned) {
    const shown = 1 + Math.floor((time - drawTalks) / BALL_STEP);
    const labels = draw.drawn.slice(0, shown).map((ball) => draw.balls[ball]?.label);
    return steady([big(`뽑힌 번호 ${labels.join(', ')}`)]);
  }
  if (time < timeline.belowFloor)
    return steady(
      [
        big(`예정가격 ${wonText(replay.planned)}`),
        { text: `× ${floor.times}`, tone: 'soft', size: 'medium' }
      ],
      timeline.planned
    );
  if (winner === null || time < timeline.headline) {
    const below = big(`하한미달 ${formatCount(belowFloorAt(replay, timeline, time), '곳')}`);
    if (winner !== null) return { parts: [below], since: 0, until: timeline.headline };
    const rested = time >= timeline.drawRests;
    const unknown: HeadlinePart = { text: '결과 모름', tone: 'soft', size: 'small' };
    return steady(rested ? [below, unknown] : [below], timeline.belowFloor);
  }
  return steady(resultParts(replay, winner), timeline.headline);
}

/** 하한선을 그은 뒤 하한미달을 0.7초 동안 세어 올린다. */
const COUNT_UP = 700;

function belowFloorAt({ belowFloorCount }: Replay, timeline: Timeline, time: number): number {
  return Math.round(belowFloorCount * Math.min(1, (time - timeline.belowFloor) / COUNT_UP));
}

function counting({ bids }: Replay, timeline: Timeline, time: number): readonly HeadlinePart[] {
  const placed = placedBids(timeline, bids.length, time);
  const instant = bids[placed - 1]?.submittedAt ?? null;
  return [
    big(formatCount(placed, '곳')),
    ...(instant === null
      ? []
      : [{ text: momentText(instant), tone: 'soft', size: 'small' } as const])
  ];
}

function resultParts(replay: Replay, winner: ReplayBid): readonly HeadlinePart[] {
  const { mine } = replay;
  const gap = resultGap(replay, winner);
  if (winner.mine)
    return [
      { text: winner.firm, tone: 'mine', size: 'big', name: { firm: winner.firm, tail: '' } },
      { text: '낙찰', tone: 'award', size: 'big' },
      ...(gap === null ? [] : [big(gap)])
    ];
  const tail = mine === null ? ' 낙찰' : mine.count > 1 ? ` 외 ${mine.count - 1}곳` : '';
  const firm = mine === null ? winner.firm : mine.top.firm;
  return [
    ...(gap === null ? [] : [big(gap)]),
    {
      text: `${firm}${tail}`,
      tone: mine === null ? 'award' : 'mine',
      size: 'small',
      name: { firm, tail }
    }
  ];
}

/**
 * 낙찰이 얼마 차이였는지다. 내가 넣고 받지 못했으면 내 값과, 아니면 낙찰 다음 업체와 견준다. 금액을 관측하지 못한 업체와는 견주지 않아 null이다.
 */
export function resultGap(replay: Replay, winner: ReplayBid): string | null {
  const { mine, runnerUp, floor, lowerLost } = replay;
  if (mine !== null && !winner.mine) {
    const { won, belowFloor } = mine.top;
    if (won === null) return null;
    if (belowFloor) return `하한보다 ${wonText(wonGap(floor.won, won))} 아래`;
    if (winner.won === null) return null;
    if (won === winner.won) return '낙찰과 같은 금액';
    return `낙찰보다 ${wonText(wonGap(won, winner.won))} ${won > winner.won ? '위' : '아래'}`;
  }
  if (winner.won === null) return null;
  if (runnerUp === null || (lowerLost && !winner.mine))
    return `하한보다 ${wonText(wonGap(winner.won, floor.won))} 위`;
  const { bid, place } = runnerUp;
  if (bid.won === null) return null;
  return bid.won === winner.won
    ? `${place}와 같은 금액`
    : `${place}보다 ${wonText(wonGap(bid.won, winner.won))} 아래`;
}

/** 결과 장면을 한 문장으로 읽어 준다. */
export function spokenResult(replay: Replay, school: string): string {
  const { winner, floor, bids } = replay;
  const facts = `${school}, 참여 ${formatCount(bids.length, '곳')}, 하한 ${floor.rate.text}`;
  if (winner === null) return `${facts}, 결과 모름`;
  const gap = resultGap(replay, winner);
  return `${facts}, ${winner.firm} 낙찰 ${winner.rate.text}${gap === null ? '' : `, ${gap}`}`;
}

const big = (text: string): HeadlinePart => ({ text, tone: 'plain', size: 'big' });

/** 다음 글로 바뀔 때까지 그대로 있는 글이다. */
const steady = (parts: readonly HeadlinePart[], since = 0): Headline => ({
  parts,
  since,
  until: null
});
