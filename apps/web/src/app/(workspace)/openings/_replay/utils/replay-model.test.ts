import { describe, expect, test } from 'bun:test';

import {
  businessNotice,
  rosterOf,
  type FixtureBid
} from '@/app/(workspace)/openings/__fixtures__/auction-roster';
import { awarded, openingDay } from '@/app/(workspace)/openings/__fixtures__/opening-day';
import { REPLAY_NOTICE } from '@/app/(workspace)/openings/__fixtures__/replay-notice';
import type { MyNotice } from '@/app/(workspace)/openings/_utils/my-notices';
import { openingNotices } from '@/app/(workspace)/openings/_utils/opening-notice';
import { replayOf, type Replay } from './replay-model';
import { wonText } from './won';

const businessOf = new Map([
  ['100', '1'],
  ['101', '2']
]);

function replay(bids: readonly FixtureBid[], mine: MyNotice | null = null): Replay {
  const made = replayOf({ notice: REPLAY_NOTICE, roster: rosterOf(bids), mine, businessOf });
  if (made === null) throw new Error('다시 볼 수 있는 공고여야 합니다.');
  return made;
}

const names = (bids: readonly { readonly firm: string }[]) => bids.map(({ firm }) => firm);

const PLAIN: readonly FixtureBid[] = [
  { name: '(주)해들푸드', won: 9_060_000, rank: 2 },
  { name: '너른들축산', won: 9_050_000, rank: 1, awarded: true },
  { name: '별빛식품', won: 9_000_000 },
  { name: '물결수산', won: 9_200_000, rank: 3 }
];

describe('다시 보기 한 편의 재료', () => {
  test('넣은 순서로 두고 하한과 예정가격을 원으로 말한다', () => {
    const { bids, floor, planned, belowFloorCount, winner } = replay(PLAIN);
    expect(names(bids)).toEqual(['해들푸드', '너른들축산', '별빛식품', '물결수산']);
    expect(floor.rate.text).toBe('90.450%');
    expect([wonText(floor.won), floor.times, wonText(planned)]).toEqual([
      '9,045,000원',
      '90%',
      '10,050,000원'
    ]);
    expect(belowFloorCount).toBe(1);
    expect(winner?.firm).toBe('너른들축산');
  });

  test('넣은 시각을 모르는 업체는 맨 뒤에 선다', () => {
    const { bids } = replay([
      { name: '물결수산', won: 9_100_000, submittedAt: null },
      { name: '별빛식품', won: 9_200_000, awarded: true }
    ]);
    expect(names(bids)).toEqual(['별빛식품', '물결수산']);
  });

  test('낙찰 다음 업체는 하한미달과 철회를 건너뛴다', () => {
    const { runnerUp } = replay([
      { name: '너른들축산', won: 9_050_000, rank: 1, awarded: true },
      { name: '봄비농산', won: 9_051_000, withdrawn: true },
      { name: '별빛식품', won: 9_000_000 },
      { name: '물결수산', won: 9_055_000, rank: 2 }
    ]);
    expect([runnerUp?.bid.firm, runnerUp?.place]).toEqual(['물결수산', '2위']);
  });

  test('가장 낮은 값이 아닌 업체가 낙찰되면 명단의 순위로 견준다', () => {
    const { runnerUp, lowerLost } = replay([
      { name: '봄비농산', won: 9_046_000, rank: 1 },
      { name: '너른들축산', won: 9_050_000, rank: 2, awarded: true },
      { name: '물결수산', won: 9_055_000, rank: 3 }
    ]);
    expect(lowerLost).toBe(true);
    expect(runnerUp?.place).toBe('3위');
  });

  test('낙찰 업체에 철회 표시가 있어도 순서에 남고, 다른 철회 업체는 따로 묶는다', () => {
    const { byAmount, withdrawn } = replay([
      { name: '너른들축산', won: 9_050_000, awarded: true, withdrawn: true },
      { name: '봄비농산', won: 9_051_000, withdrawn: true },
      { name: '물결수산', won: 9_055_000 }
    ]);
    expect(names(byAmount)).toEqual(['너른들축산', '물결수산']);
    expect(names(withdrawn)).toEqual(['봄비농산']);
  });

  test('내 사업장은 이름이 아니라 업체 id로 찾고 서버가 고른 대표를 쓴다', () => {
    const mine = businessNotice([
      { businessId: '1', rate: '90.6000' },
      { businessId: '2', rate: '90.5000', representative: true }
    ]);
    const { bids, mine: own } = replay(
      [
        { name: '주식회사 가나푸드 본점', won: 9_060_000 },
        { name: '다라식품', won: 9_055_000 },
        { name: '가나푸드', won: 9_050_000, awarded: true }
      ],
      mine
    );
    expect(bids.map((bid) => bid.mine)).toEqual([true, true, false]);
    expect([own?.top.firm, own?.count]).toEqual(['다라식품', 2]);
  });

  test('서버가 고른 대표가 철회했으면 남은 내 값과 그 사업장의 추천값을 쓴다', () => {
    const mine = businessNotice([
      {
        businessId: '1',
        rate: '90.5000',
        representative: true,
        recommended: { rate: '90.4600', won: '9046000.00', wins: true }
      },
      {
        businessId: '2',
        rate: '90.7000',
        recommended: { rate: '90.4800', won: '9048000.00', wins: false }
      }
    ]);
    const { mine: own, recommended } = replay(
      [
        { name: '가나푸드', won: 9_050_000, withdrawn: true },
        { name: '다라식품', won: 9_070_000 },
        { name: '별빛식품', won: 9_060_000, awarded: true }
      ],
      mine
    );
    expect(own?.top.firm).toBe('다라식품');
    expect(recommended?.text).toBe('90.480%');
  });

  test('낙찰 업체와 같은 금액이라 원천이 같은 순위로 적었으면 다음 업체의 순위는 명단에서 센다', () => {
    const { runnerUp } = replay([
      { name: '별빛식품', won: 9_050_000, rank: 1, awarded: true },
      { name: '물결수산', won: 9_050_000, rank: 1 }
    ]);
    expect([runnerUp?.bid.firm, runnerUp?.place]).toEqual(['물결수산', '2위']);
  });

  test('내 사업장이 모두 철회했으면 견줄 내 값이 없고, 명단에서는 여전히 내 업체다', () => {
    const mine = businessNotice([{ businessId: '1', rate: '90.5000', representative: true }]);
    const { mine: own, withdrawn } = replay(
      [
        { name: '가나푸드', won: 9_050_000, withdrawn: true },
        { name: '별빛식품', won: 9_060_000, awarded: true }
      ],
      mine
    );
    expect(own).toBeNull();
    expect(withdrawn.map(({ firm, mine: marked }) => [firm, marked])).toEqual([['가나푸드', true]]);
  });

  test('추천값이면 낙찰이라는 말은 내가 낙찰받지 않은 공고에만 남긴다', () => {
    const recommended = { rate: '90.4600', won: '9046000.00', wins: true };
    const mine = businessNotice([
      { businessId: '1', rate: '90.6000', representative: true, recommended }
    ]);
    const lost = replay(
      [
        { name: '가나푸드', won: 9_060_000 },
        { name: '별빛식품', won: 9_050_000, awarded: true }
      ],
      mine
    );
    expect(lost.recommended?.wins).toBe(true);
    const won = replay([{ name: '가나푸드', won: 9_060_000, awarded: true }], mine);
    expect(won.recommended?.wins).toBe(false);
  });

  test('고른 번호는 후보의 자리로 바꾸고, 뽑힌 번호는 원천의 표시를 따른다', () => {
    const { draw, bids } = replay([
      { name: '별빛식품', won: 9_050_000, awarded: true, numbers: ['02', '15', '77'] }
    ]);
    expect(bids[0]?.picks).toEqual([1, 14]);
    expect(draw?.drawn.map((ball) => draw.balls[ball]?.label)).toEqual(['2', '5', '9', '14']);
    expect(draw?.balls[1]?.amount).toBe('10,000,000');
  });

  test('하한율이 88%나 90%가 아니어도 눈금은 정수에서 시작하고, 곱한 하한율은 그대로 말한다', () => {
    const [notice] = openingNotices(
      openingDay([awarded('10', { floorRate: { value: '84.245', unit: 'percentage-points' } })])
    );
    const made = replayOf({
      notice: notice!,
      roster: rosterOf(PLAIN),
      mine: null,
      businessOf: new Map()
    });
    expect([made?.floor.axis, made?.floor.times]).toEqual([84, '84.245%']);
  });

  test('이름이 없는 업체도 자리를 지키고, 금액을 모르는 업체는 투찰률로 줄을 세운다', () => {
    const { byAmount } = replay([
      { name: '물결수산', won: 9_200_000 },
      { name: null, won: null, rate: 90.5 },
      { name: '별빛식품', won: 9_050_000, awarded: true }
    ]);
    expect(names(byAmount)).toEqual(['별빛식품', '이름 없는 업체', '물결수산']);
    expect(byAmount[1]?.won).toBeNull();
  });
});

describe('다시 볼 수 없는 공고', () => {
  const made = (over: Parameters<typeof rosterOf>[1]) =>
    replayOf({
      notice: REPLAY_NOTICE,
      roster: rosterOf(PLAIN, over),
      mine: null,
      businessOf: new Map()
    });
  const drawn = rosterOf(PLAIN).draw!;

  test('명단이 아직이거나 예정가격이나 하한을 모르면 없다', () => {
    expect(made({ draw: { state: 'pending' } })).toBeNull();
    expect(made({ draw: { state: 'not-observed', plannedAmount: null, floor: null } })).toBeNull();
    expect(made({ rows: [] })).toBeNull();
  });

  test('후보를 모르거나 뽑힌 표시가 없으면 번호 없이 다시 본다', () => {
    if (drawn.state !== 'observed') throw new Error('후보가 있는 시험 자료여야 합니다.');
    const { plannedAmount, floor, candidates } = drawn;
    expect(made({ draw: { state: 'not-observed', plannedAmount, floor } })?.draw).toBeNull();
    const unmarked = candidates.map((candidate) => ({ ...candidate, selected: null }));
    expect(made({ draw: { ...drawn, candidates: unmarked } })?.draw).toBeNull();
  });

  test('낙찰 표시가 없는 명단은 낙찰 없이 다시 본다', () => {
    expect(made({ award: null })?.winner).toBeNull();
  });
});
