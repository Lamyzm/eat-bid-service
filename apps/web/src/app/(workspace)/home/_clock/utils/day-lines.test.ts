import { describe, expect, test } from 'bun:test';

import { openedRow, waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import { kst, openAuction } from '@/app/(workspace)/home/__fixtures__/notices';
import { dayTotal, type DayTotalInput } from './day-lines';
import { dayNotices, type ValueState } from './day-notices';
import { dayOpenings } from './day-openings';

const DAY = '2026-11-23';
const NOW = Date.parse(kst(10, 42));

function total({
  states = [],
  rows = [],
  ...input
}: Partial<Omit<DayTotalInput, 'notices' | 'openings'>> & {
  /** 마감 전 공고마다의 값 상태다. */
  readonly states?: readonly (ValueState | null)[];
  /** 오늘 개찰하는 내 줄이다. */
  readonly rows?: Parameters<typeof dayOpenings>[0];
}) {
  const ids = states.map((_, index) => String(index + 1));
  return dayTotal({
    phase: 'before',
    day: DAY,
    today: DAY,
    openCount: states.length,
    floor88Count: null,
    unread: {},
    ...input,
    openings: dayOpenings(rows, NOW),
    notices: dayNotices({
      now: NOW,
      listed: ids.map((id) => openAuction(id, kst(14))),
      rows: [],
      countedHours: [],
      entered: null,
      states: new Map(
        states.flatMap((state, index) => (state === null ? [] : [[ids[index]!, state] as const]))
      )
    })
  });
}

const texts = ({ lines }: ReturnType<typeof total>) =>
  lines.map(({ label, value }) => `${label} ${value}`);

describe('시계 칸 오른쪽의 수와 줄', () => {
  test('개찰 전에는 값이 있는 공고, 계산 전, 하한율 88%의 합이 오늘 넣을 공고다', () => {
    const shown = total({
      states: ['value', 'not-opened', 'value', 'not-computed', 'floor-rate-excluded']
    });
    expect(shown.title).toBe('오늘 넣을 공고');
    expect(shown.count).toBe(5);
    expect(texts(shown)).toEqual(['eatbid 추천 3건', '계산 전 1건', '하한율 88% 1건']);
  });

  test('이용권이 없으면 추천 줄이 이용권 없음을 말하고, 상태를 아직 모르면 줄표다', () => {
    expect(texts(total({ states: ['no-pass', 'floor-rate-excluded'] }))).toEqual([
      'eatbid 추천 이용권 없음',
      '하한율 88% 1건'
    ]);
    expect(texts(total({ states: ['value', null] }))).toEqual(['eatbid 추천 –']);
  });

  test('공고가 아주 많아 다 읽지 못한 날에는 서버가 센 하한율 88%만 말한다', () => {
    expect(texts(total({ states: ['value'], openCount: 340, floor88Count: 68 }))).toEqual([
      '하한율 88% 68건'
    ]);
  });

  test('결과가 들어오는 동안에는 명단 나오기 전, 결과 나옴, 오늘 낙찰을 말한다', () => {
    const shown = total({
      phase: 'mid',
      states: ['value', 'value'],
      rows: [
        openedRow({ auctionId: '11', openedAt: kst(10), state: { result: 'won' } }),
        openedRow({ auctionId: '12', openedAt: kst(10) }),
        waitingRow({ auctionId: '13', openedAt: kst(10, 30) })
      ]
    });
    expect(shown.count).toBe(2);
    expect(texts(shown)).toEqual(['명단 나오기 전 1건', '결과 나옴 2건', '오늘 낙찰 1건']);
  });

  test('마감이 모두 지나고 아직 개찰한 공고가 없으면 개찰 전인 공고 수를 말한다', () => {
    const rows = ['11', '12'].map((auctionId) => waitingRow({ auctionId, openedAt: kst(11) }));
    const shown = total({ phase: 'mid', rows });
    expect(shown).toMatchObject({ title: '오늘 넣을 공고', count: 0 });
    expect(texts(shown)).toEqual(['개찰 전 2건']);
  });

  test('모두 개찰했으면 결과마다의 수를 말하고 낙찰은 0건이어도 적는다', () => {
    const shown = total({
      phase: 'late',
      openCount: 0,
      rows: [
        openedRow({ auctionId: '11', openedAt: kst(10) }),
        openedRow({ auctionId: '12', openedAt: kst(10), state: { result: 'below-floor' } })
      ]
    });
    expect(shown).toMatchObject({ title: '오늘 결과', count: 2 });
    expect(texts(shown)).toEqual(['낙찰 0건', '하한 위 1건', '하한미달 1건']);
  });

  test('모두 개찰했어도 명단이 덜 나왔으면 들어오는 동안과 같은 세 줄이다', () => {
    const shown = total({
      phase: 'late',
      openCount: 0,
      rows: [
        openedRow({ auctionId: '11', openedAt: kst(10), state: { result: 'won' } }),
        openedRow({ auctionId: '12', openedAt: kst(10), state: { result: 'below-floor' } }),
        waitingRow({ auctionId: '13', openedAt: kst(10, 30) })
      ]
    });
    expect(shown.count).toBe(3);
    expect(texts(shown)).toEqual(['명단 나오기 전 1건', '결과 나옴 2건', '오늘 낙찰 1건']);
  });

  test('결과의 갈래가 네 가지면 앞의 둘만 이름을 쓰고 나머지는 한 줄로 모은다', () => {
    const shown = total({
      phase: 'late',
      openCount: 0,
      rows: [
        openedRow({ auctionId: '11', openedAt: kst(10), state: { result: 'won' } }),
        openedRow({ auctionId: '12', openedAt: kst(10) }),
        openedRow({ auctionId: '13', openedAt: kst(10), state: { result: 'below-floor' } }),
        openedRow({ auctionId: '14', openedAt: kst(10), state: { result: 'failed' } })
      ]
    });
    expect(texts(shown)).toEqual(['낙찰 1건', '하한 위 1건', '그 밖 2건']);
  });

  test('다음 마감일을 보이면 제목이 그날을 말한다', () => {
    expect(total({ phase: 'off', day: '2026-11-24', states: [] }).title).toBe('내일 넣을 공고');
  });

  test('공고를 읽지 못했으면 0건이라고 하지 않고 언제까지 수집했는지 말한다', () => {
    const shown = total({
      phase: 'off',
      states: [],
      unread: { notices: { noun: null, at: '어제 18:30' } }
    });
    expect(shown.count).toBeNull();
    expect(texts(shown)).toEqual(['마지막 수집 어제 18:30']);
  });
});
