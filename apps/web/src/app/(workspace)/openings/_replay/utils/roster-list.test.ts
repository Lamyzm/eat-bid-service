import { describe, expect, test } from 'bun:test';

import { businessNotice, rosterOf } from '@/app/(workspace)/openings/__fixtures__/auction-roster';
import { REPLAY_NOTICE } from '@/app/(workspace)/openings/__fixtures__/replay-notice';
import { replayOf } from './replay-model';
import { recentLines, resultLines, rosterMomentAt, type RosterLine } from './roster-list';
import { timelineOf } from './timeline';

const mine = (won: number) =>
  businessNotice([
    {
      businessId: '1',
      rate: '90.6000',
      representative: true,
      recommended: { rate: (won / 100_000).toFixed(4), won: `${won}.00`, wins: false }
    }
  ]);

const replay = (recommended = 9_047_000) =>
  replayOf({
    notice: REPLAY_NOTICE,
    roster: rosterOf([
      { name: '가나푸드', won: 9_060_000, rank: 2 },
      { name: '별빛식품', won: 9_000_000 },
      { name: '해들푸드', won: 9_050_000, rank: 1, awarded: true },
      { name: '봄비농산', won: 9_100_000, withdrawn: true }
    ]),
    mine: mine(recommended),
    businessOf: new Map([['100', '1']])
  })!;

const said = (line: RosterLine): string => {
  switch (line.kind) {
    case 'bid':
      return `${line.place}|${line.bid.firm}`;
    case 'recommended':
      return `추천 ${line.rate}`;
    default:
      return line.text;
  }
};

describe('다시 보기 명단', () => {
  test('결과에서는 금액이 낮은 순서로 하한과 추천을 제자리에 넣고 철회를 맨 아래에 묶는다', () => {
    expect(resultLines(replay()).map(said)).toEqual([
      '|별빛식품',
      '하한 90.450%',
      '추천 90.470%',
      '1|해들푸드',
      '2|가나푸드',
      '철회 1곳',
      '|봄비농산'
    ]);
  });

  test('하한보다 낮은 추천은 하한 구분선 위에 선다', () => {
    expect(resultLines(replay(9_010_000)).map(said).slice(0, 3)).toEqual([
      '|별빛식품',
      '추천 90.100%',
      '하한 90.450%'
    ]);
    expect(resultLines(replay(9_900_000)).map(said)[4]).toBe('추천 99.000%');
  });

  test('재생하는 동안은 최근에 넣은 업체가 맨 위이고 넣은 차례를 쓴다', () => {
    expect(recentLines(replay(), 3).map(said)).toEqual(['3|해들푸드', '2|별빛식품', '1|가나푸드']);
    expect(recentLines(replay(), 3, 1).map(said)).toEqual(['3|해들푸드']);
  });

  test('낙찰이 나온 뒤에야 순위로 바뀐다', () => {
    const timeline = timelineOf({ bidCount: 4, withDraw: true, awarded: true });
    expect(rosterMomentAt(timeline, 4, timeline.bidsPlaced / 2)).toEqual({
      kind: 'counting',
      placed: 2
    });
    expect(rosterMomentAt(timeline, 4, timeline.drawEnd)).toEqual({
      kind: 'placed',
      dimmed: false
    });
    expect(rosterMomentAt(timeline, 4, timeline.awardStart)).toEqual({
      kind: 'placed',
      dimmed: true
    });
    expect(rosterMomentAt(timeline, 4, timeline.end)).toEqual({ kind: 'result' });
  });
});
