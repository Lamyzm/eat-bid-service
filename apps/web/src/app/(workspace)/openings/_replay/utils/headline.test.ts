import { describe, expect, test } from 'bun:test';

import {
  businessNotice,
  rosterOf,
  type FixtureBid
} from '@/app/(workspace)/openings/__fixtures__/auction-roster';
import { REPLAY_NOTICE } from '@/app/(workspace)/openings/__fixtures__/replay-notice';
import type { MyNotice } from '@/app/(workspace)/openings/_utils/my-notices';
import { headlineAt, spokenResult } from './headline';
import { replayOf, type Replay } from './replay-model';
import { timelineOf, type Timeline } from './timeline';

function shown(
  bids: readonly FixtureBid[],
  mine: MyNotice | null = null,
  over: Parameters<typeof rosterOf>[1] = {}
): { readonly replay: Replay; readonly timeline: Timeline } {
  const replay = replayOf({
    notice: REPLAY_NOTICE,
    roster: rosterOf(bids, over),
    mine,
    businessOf: new Map([
      ['100', '1'],
      ['101', '2']
    ])
  })!;
  return {
    replay,
    timeline: timelineOf({
      bidCount: replay.bids.length,
      withDraw: replay.draw !== null,
      awarded: replay.winner !== null
    })
  };
}

const said = ({ replay, timeline }: ReturnType<typeof shown>, time = timeline.end) =>
  headlineAt(replay, timeline, time)
    .parts.map(({ text }) => text)
    .join(' ');

const WINNER = { name: '해들푸드', won: 9_050_000, rank: 1, awarded: true } as const;
const OWN = businessNotice([{ businessId: '1', rate: '90.6000', representative: true }]);

describe('결과 장면의 큰 글씨', () => {
  test('넣지 않은 공고는 낙찰이 다음 업체보다 얼마나 아래였는지 말한다', () => {
    const other = { name: '물결수산', won: 9_052_000, rank: 2 };
    expect(said(shown([WINNER, other]))).toBe('2위보다 2,000원 아래 해들푸드 낙찰');
    expect(said(shown([WINNER, { ...other, won: 9_050_000 }]))).toBe(
      '2위와 같은 금액 해들푸드 낙찰'
    );
  });

  test('다음 업체가 없거나 더 낮은 값이 있었으면 하한과 견준다', () => {
    expect(said(shown([WINNER]))).toBe('하한보다 5,000원 위 해들푸드 낙찰');
    const lower = { name: '봄비농산', won: 9_046_000, rank: 1 };
    const higher = { name: '물결수산', won: 9_055_000, rank: 3 };
    expect(said(shown([lower, { ...WINNER, rank: 2 }, higher]))).toBe(
      '하한보다 5,000원 위 해들푸드 낙찰'
    );
  });

  test('원천이 하한과 같거나 하한보다 낮은 값을 낙찰로 적었으면 그대로 견준다', () => {
    expect(said(shown([{ ...WINNER, won: 9_045_000 }]))).toBe('하한과 같은 금액 해들푸드 낙찰');
    expect(said(shown([{ ...WINNER, won: 9_044_000 }]))).toBe(
      '하한보다 1,000원 아래 해들푸드 낙찰'
    );
  });

  test('내 사업장이 모두 철회한 공고는 넣지 않은 공고처럼 말한다', () => {
    const own = { name: '가나푸드', won: 9_046_000, withdrawn: true };
    const other = { name: '물결수산', won: 9_052_000, rank: 2 };
    expect(said(shown([own, WINNER, other], OWN))).toBe('2위보다 2,000원 아래 해들푸드 낙찰');
  });

  test('넣고 낙찰받지 못하면 내 값과 낙찰을 견주고 사업장 이름을 붙인다', () => {
    const own = { name: '가나푸드', won: 9_065_000 };
    expect(said(shown([own, WINNER], OWN))).toBe('낙찰보다 15,000원 위 가나푸드');
    expect(said(shown([{ ...own, won: 9_048_000 }, WINNER], OWN))).toBe(
      '낙찰보다 2,000원 아래 가나푸드'
    );
    expect(said(shown([{ ...own, won: 9_050_000 }, WINNER], OWN))).toBe(
      '낙찰과 같은 금액 가나푸드'
    );
    expect(said(shown([{ ...own, won: 9_043_800 }, WINNER], OWN))).toBe(
      '하한보다 1,200원 아래 가나푸드'
    );
  });

  test('내 사업장이 여럿이면 대표 이름 뒤에 나머지 수를 붙인다', () => {
    const two = businessNotice([
      { businessId: '1', rate: '90.6000', representative: true },
      { businessId: '2', rate: '90.7000' }
    ]);
    const bids = [
      { name: '가나푸드', won: 9_060_000 },
      { name: '다라식품', won: 9_070_000 },
      WINNER
    ];
    expect(said(shown(bids, two))).toBe('낙찰보다 10,000원 위 가나푸드 외 1곳');
  });

  test('내가 낙찰받으면 이름과 낙찰을 앞세운다', () => {
    const other = { name: '물결수산', won: 9_052_000, rank: 2 };
    expect(said(shown([{ ...WINNER, name: '가나푸드' }, other], OWN))).toBe(
      '가나푸드 낙찰 2위보다 2,000원 아래'
    );
  });

  test('금액을 관측하지 못한 값과는 원 차이를 말하지 않는다', () => {
    const own = { name: '가나푸드', won: null, rate: 90.3 };
    expect(said(shown([own, WINNER], OWN))).toBe('가나푸드');
  });

  test('낙찰 표시가 없으면 하한미달 수와 결과 모름을 쓴다', () => {
    const bids = [
      { name: '별빛식품', won: 9_000_000 },
      { name: '물결수산', won: 9_055_000 }
    ];
    expect(said(shown(bids))).toBe('하한미달 1곳 결과 모름');
  });
});

describe('재생하는 동안의 큰 글씨', () => {
  const scene = shown([
    { name: '별빛식품', won: 9_000_000 },
    WINNER,
    { name: '물결수산', won: 9_055_000, rank: 2 }
  ]);
  const { timeline } = scene;

  test('단계마다 지금 바뀌는 것을 말한다', () => {
    const steps = [
      [timeline.bidsPlaced * 0.4, '1곳 11월 20일 09:00'],
      [timeline.drawStart, '참여 3곳'],
      [timeline.drawStart + 200, '뽑힌 번호 2'],
      [timeline.drawEnd, '뽑힌 번호 2, 5, 9, 14'],
      [timeline.planned, '예정가격 10,050,000원 × 90%'],
      [timeline.awardStart, '하한미달 1곳']
    ] as const;
    for (const [time, text] of steps) expect(said(scene, time)).toBe(text);
  });

  test('낙찰 단계 전에는 낙찰 업체를 말하지 않는다', () => {
    for (let time = 0; time < timeline.headline; time += 50)
      expect(said(scene, time)).not.toContain('해들푸드');
  });

  test('후보 금액이 없으면 번호를 건너뛴다', () => {
    const { plannedAmount, floor } = rosterOf([WINNER]).draw as Extract<
      NonNullable<ReturnType<typeof rosterOf>['draw']>,
      { state: 'observed' }
    >;
    const plain = shown([WINNER], null, { draw: { state: 'not-observed', plannedAmount, floor } });
    for (let time = 0; time <= plain.timeline.end; time += 50)
      expect(said(plain, time)).not.toContain('뽑힌 번호');
  });
});

describe('낭독기가 읽는 결과', () => {
  const DRAWN = '뽑힌 번호 2, 5, 9, 14, 예정가격 10,050,000원, 기초금액 대비 하한 90.450%';
  const other = { name: '물결수산', won: 9_052_000, rank: 2 };
  // 금액은 기초금액의 90.600%다. 명단에는 셋째 자리까지만 적힌 투찰률이 있어, 거기서 옮긴 %는 90.5997이고 버리면 90.599%다.
  const own = { name: '가나푸드', won: 9_060_000, rank: 3 };
  const read = (...input: Parameters<typeof shown>) =>
    spokenResult(shown(...input).replay, '가온중학교');

  test('넣지 않은 공고는 낙찰 업체를 2위와 견준다', () => {
    expect(read([WINNER, other])).toBe(
      `가온중학교, 참여 2곳, ${DRAWN}, 해들푸드 낙찰 90.500%, 2위보다 2,000원 아래`
    );
  });

  test('내가 넣은 공고는 내 사업장을 먼저 말하고 그 값의 차이를 말한다', () => {
    expect(read([own, WINNER, other], OWN)).toBe(
      `가온중학교, 참여 3곳, ${DRAWN}, 해들푸드 낙찰 90.500%, 내 사업장 가나푸드 90.599%, 낙찰보다 10,000원 위`
    );
  });

  test('내가 낙찰받았으면 낙찰 업체가 내 사업장이라고 말한다', () => {
    expect(read([{ ...own, won: 9_050_000, rank: 1, awarded: true }, other], OWN)).toBe(
      `가온중학교, 참여 2곳, ${DRAWN}, 내 사업장 가나푸드 낙찰 90.500%, 2위보다 2,000원 아래`
    );
  });

  test('낙찰을 모르면 내 값까지 말하고 결과를 모른다고 말한다', () => {
    expect(read([own, other], OWN)).toBe(
      `가온중학교, 참여 2곳, ${DRAWN}, 내 사업장 가나푸드 90.599%, 결과 모름`
    );
  });
});
