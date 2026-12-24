import type { MyHomeOpeningDayWire } from '@eatbid/contracts/api/v2/me';
import { describe, expect, test } from 'bun:test';

import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { openedRow, value, waitingRow } from '@/app/(workspace)/home/__fixtures__/home';
import type { IntakeLane } from '@/app/(workspace)/home/_utils/intake-mark';
import { waitingNoticesOfHome } from '@/app/(workspace)/home/_utils/notices';
import { openingList, timeOfHour, waitingColumns, type TimeGroup } from './opening-list';

type OpeningDay = Extract<MyHomeOpeningDayWire, { kind: 'rows' }>;

const NOW = instantMilliseconds('2026-11-23T01:42:00Z');
const ELEVEN = '2026-11-23T02:00:00Z';

function dayOf(
  rows: OpeningDay['rows'],
  {
    next = null,
    auctionCount = rows.length,
    resulted = 0
  }: {
    readonly next?: string | null;
    readonly auctionCount?: number;
    readonly resulted?: number;
  } = {}
): OpeningDay {
  return {
    kind: 'rows',
    day: '2026-11-23',
    today: true,
    auctionCount,
    resulted,
    rosterPending: 0,
    beforeOpening: auctionCount - resulted,
    hours: [],
    next: next === null ? null : { openedAt: next, day: '2026-11-23', auctionCount: 1 },
    rows
  };
}

const shapeOf = (
  groups: readonly TimeGroup<{ readonly auctionId: string }>[]
): readonly (readonly [string, number, readonly string[]])[] =>
  groups.map((group) => [group.time, group.hour, group.notices.map(({ auctionId }) => auctionId)]);

const notices = (count: number) =>
  waitingNoticesOfHome(
    Array.from({ length: count }, (_, index) =>
      waitingRow({ businessId: String(count - index), state: { submitted: value('90.0000') } })
    )
  );

describe('시계 펼침의 하루치 목록', () => {
  test('그날 공고를 모두 개찰 시각마다 묶어 이른 시각부터 놓고, 묶음마다 다이얼의 시간대를 안다', () => {
    const { opened, waiting } = openingList(
      dayOf([
        waitingRow({ auctionId: '4', openedAt: '2026-11-23T04:00:00Z' }),
        waitingRow({ auctionId: '3', openedAt: '2026-11-23T02:30:00Z' }),
        waitingRow({ auctionId: '2', openedAt: ELEVEN }),
        openedRow({ auctionId: '1', openedAt: '2026-11-23T01:00:00Z' }),
        openedRow({ auctionId: '0', openedAt: '2026-11-23T00:00:00Z' })
      ]),
      NOW,
      []
    );
    expect(shapeOf(opened)).toEqual([
      ['09:00', 9, ['0']],
      ['10:00', 10, ['1']]
    ]);
    expect(shapeOf(waiting)).toEqual([
      ['11:00', 11, ['2']],
      ['11:30', 11, ['3']],
      ['13:00', 13, ['4']]
    ]);
  });

  test('바늘이 가리킨 시간대에 30분 간격의 묶음이 여럿이면 앞의 하나만 짚고, 공고가 없는 시간대는 짚지 않는다', () => {
    const list = openingList(
      dayOf([
        openedRow({ auctionId: '1', openedAt: '2026-11-23T01:00:00Z' }),
        waitingRow({ auctionId: '2', openedAt: '2026-11-23T01:50:00Z' }),
        waitingRow({ auctionId: '3', openedAt: '2026-11-23T02:30:00Z' })
      ]),
      NOW,
      []
    );
    expect([10, 11, 12].map((hour) => timeOfHour(list, hour))).toEqual(['10:00', '11:30', null]);
  });

  test('같은 시각의 결과는 낙찰부터 놓는다', () => {
    const { opened } = openingList(
      dayOf([
        openedRow({ auctionId: '1', state: { result: 'below-floor' } }),
        openedRow({ auctionId: '2', state: { result: 'won' } })
      ]),
      NOW,
      []
    );
    expect(opened[0]?.notices.map((notice) => notice.auctionId)).toEqual(['2', '1']);
  });

  test('머리는 오늘 남은 개찰이 있으면 그 시각과 남은 시간을 말한다', () => {
    const day = dayOf([waitingRow({ openedAt: ELEVEN })], { next: ELEVEN });
    expect(openingList(day, NOW, []).head).toEqual({
      title: '다음 개찰 11:00',
      note: { kind: 'countdown', openedAt: ELEVEN }
    });
  });

  test('오늘 개찰이 끝났으면 결과가 몇 건 나왔는지, 다 나왔으면 어떤 결과인지 말하고 다음 개찰은 날과 함께 아래에 쓴다', () => {
    const rows = [
      openedRow({ auctionId: '1', state: { result: 'above-floor' } }),
      openedRow({ auctionId: '2', state: { result: 'won' } }),
      openedRow({ auctionId: '3', state: { result: 'above-floor' } })
    ];
    const titleOf = (resulted: number, unreadLanes: readonly IntakeLane[] = []) =>
      openingList(dayOf(rows, { resulted }), NOW, unreadLanes).head.title;
    expect(titleOf(0)).toBe('개찰은 끝났고 결과는 아직 안 나왔어요');
    expect(titleOf(1)).toBe('3건 중 1건은 결과가 나왔어요');
    expect(titleOf(3)).toBe('낙찰 1건, 하한 위 2건');
    // 결과 수집이 늦으면 하나도 못 읽은 때만 결과가 안 나왔다고 하지 않는다.
    expect(titleOf(0, ['results'])).toBe('들어온 결과가 아직 없어요');
    expect(titleOf(0, ['notices'])).toBe('개찰은 끝났고 결과는 아직 안 나왔어요');
    expect(titleOf(1, ['results'])).toBe('3건 중 1건은 결과가 나왔어요');
    const tomorrow = { openedAt: '2026-11-24T00:00:00Z', day: '2026-11-24', auctionCount: 2 };
    expect(
      openingList({ ...dayOf([], { auctionCount: 1, resulted: 1 }), next: tomorrow }, NOW, []).head
        .note
    ).toEqual({ kind: 'text', text: '다음 개찰 내일 09:00' });
  });

  test('다른 날의 하루면 그날을 시각 앞에 쓰고 남은 시간은 세지 않는다', () => {
    const at = '2026-11-24T00:00:00Z';
    const tomorrow = {
      ...dayOf([waitingRow({ openedAt: at })]),
      day: '2026-11-24',
      today: false,
      next: { openedAt: at, day: '2026-11-24', auctionCount: 1 }
    };
    expect(openingList(tomorrow, NOW, []).head).toEqual({
      title: '다음 개찰 내일 09:00',
      note: null
    });
  });

  test('네 곳까지는 등록 차례의 열로 세우고 다섯 곳부터는 열로 세우지 않는다', () => {
    expect(waitingColumns(notices(4), ['1', '2', '3', '4', '5'])).toEqual(['1', '2', '3', '4']);
    expect(waitingColumns(notices(5), ['1', '2', '3', '4', '5'])).toBeNull();
  });
});
