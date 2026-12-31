/**
 * @module 책임: 그림 위의 큰 글씨와 옆의 작은 글씨를 정한다. 단계마다 지금 바뀌는 것을 말하고, 낙찰이 나오면 얼마 차이였는지를 말한다(PDR-0040 결정 9·10).
 */
import { dateText, kstDayOf, timeText } from '@/shared/lib/kst-text';
import { formatCount } from '@/shared/lib/number-format';

import type { ReplayDraw } from './replay-draw';
import type { Replay, ReplayBid } from './replay-model';
import { BALL, placedBids, SINK, type Timeline } from './timeline';
import { wonGap, wonText, type Won } from './won';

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

export const momentText = (instant: string): string =>
  `${dateText(kstDayOf(instant))} ${timeText(instant)}`;

export function headlineAt(replay: Replay, timeline: Timeline, time: number): Headline {
  const { bids, draw, floor, winner } = replay;
  if (time < timeline.bidsPlaced) return steady(counting(replay, timeline, time));
  const drawTalks = timeline.drawStart + BALL.lead;
  if (time < drawTalks || (draw === null && time < timeline.planned))
    return steady([big(`참여 ${formatCount(bids.length, '곳')}`)]);
  if (draw !== null && time < timeline.planned) {
    return steady([big(drawnText(draw, 1 + Math.floor((time - drawTalks) / BALL.step)))]);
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

const drawnText = ({ drawn, balls }: ReplayDraw, count = drawn.length): string =>
  `뽑힌 번호 ${drawn
    .slice(0, count)
    .map((ball) => balls[ball]?.label)
    .join(', ')}`;

/** 점이 가라앉는 동안 하한미달을 세어 올린다. */
function belowFloorAt({ belowFloorCount }: Replay, timeline: Timeline, time: number): number {
  return Math.round(belowFloorCount * Math.min(1, (time - timeline.belowFloor) / SINK));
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
    if (belowFloor) return fromFloor(won, floor.won);
    if (winner.won === null) return null;
    if (won === winner.won) return '낙찰과 같은 금액';
    return `낙찰보다 ${wonText(wonGap(won, winner.won))} ${won > winner.won ? '위' : '아래'}`;
  }
  if (winner.won === null) return null;
  if (runnerUp === null || (lowerLost && !winner.mine)) return fromFloor(winner.won, floor.won);
  const { bid, place } = runnerUp;
  if (bid.won === null) return null;
  return bid.won === winner.won
    ? `${place}와 같은 금액`
    : `${place}보다 ${wonText(wonGap(bid.won, winner.won))} 아래`;
}

/** 원천이 하한보다 낮은 값을 낙찰로 적은 공고도 있을 수 있어 방향을 견주어 말한다. */
function fromFloor(won: Won, floor: Won): string {
  if (won === floor) return '하한과 같은 금액';
  return `하한보다 ${wonText(wonGap(won, floor))} ${won > floor ? '위' : '아래'}`;
}

/** 결과 장면을 한 문장으로 읽어 준다. 그림의 눈금이 없으므로 %의 기준을 함께 말한다. */
export function spokenResult(replay: Replay, school: string): string {
  const { winner, floor, bids, draw, planned, mine } = replay;
  const lost = mine === null || winner?.mine === true ? null : mine.top;
  return [
    school,
    `참여 ${formatCount(bids.length, '곳')}`,
    draw === null ? null : drawnText(draw),
    `예정가격 ${wonText(planned)}`,
    `기초금액 대비 하한 ${floor.rate.text}`,
    winner === null ? null : `${ownerOf(winner)} 낙찰 ${winner.rate.text}`,
    // 차이는 바로 앞에 말한 업체의 것으로 들린다. 내 값을 견줄 때는 내 사업장을 먼저 말한다.
    lost === null ? null : `${ownerOf(lost)} ${lost.rate.text}`,
    winner === null ? '결과 모름' : resultGap(replay, winner)
  ]
    .filter((fact) => fact !== null)
    .join(', ');
}

const ownerOf = ({ mine, firm }: ReplayBid): string => (mine ? `내 사업장 ${firm}` : firm);

const big = (text: string): HeadlinePart => ({ text, tone: 'plain', size: 'big' });

/** 다음 글로 바뀔 때까지 그대로 있는 글이다. */
const steady = (parts: readonly HeadlinePart[], since = 0): Headline => ({
  parts,
  since,
  until: null
});
