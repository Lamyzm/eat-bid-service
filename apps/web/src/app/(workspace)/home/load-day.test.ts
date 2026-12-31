import type { MyBidHistorySummaryV1Response } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import type { OpenAuction, OpenAuctionListV1Response } from '@/api/auctions';

import { homeResponse, openedRow } from './__fixtures__/home';
import { daySummary, kst, openAuction } from './__fixtures__/notices';
import { startDay, type DayDependencies } from './load-day';

const TODAY = '2026-11-23';
const TOMORROW = '2026-11-24';
const page = (auctions: readonly OpenAuction[], nextCursor: string | null = null) =>
  ({ auctions, nextCursor }) as unknown as OpenAuctionListV1Response;
const NOT_LINKED = { state: 'not-linked', noticeCount: 0, areas: [], items: [] };
/** 사업장마다 한 줄이라 줄이 없으면 사업장이 없는 계정이다. */
const historyOf = (businessIds: readonly string[]) => ({
  kind: 'history' as const,
  response: {
    total: NOT_LINKED,
    businesses: businessIds.map((businessId) => ({ ...NOT_LINKED, businessId }))
  } as unknown as MyBidHistorySummaryV1Response
});

function dependencies(over: Partial<DayDependencies> = {}) {
  const asked: string[] = [];
  const input: DayDependencies = {
    businessIds: [],
    readHistory: () => (asked.push('history'), Promise.resolve(historyOf(['11']))),
    readEntered: () => (asked.push('entered'), Promise.resolve({ kind: 'forbidden' })),
    readCatalog: ({ calendarFrom }) => {
      asked.push(`catalog ${calendarFrom}`);
      return Promise.resolve(daySummary({ total: 9 }));
    },
    readDay: ({ closesOn }) => {
      asked.push(`day ${closesOn}`);
      return Promise.resolve(daySummary({ total: 1, days: [{ day: TOMORROW, count: 1 }] }));
    },
    readList: ({ closesOn }) => {
      asked.push(`list ${closesOn}`);
      return Promise.resolve(page([openAuction('1', kst(14))]));
    },
    readStates: ({ auctionIds }) => {
      asked.push(`states ${auctionIds.join()}`);
      return Promise.resolve({ kind: 'forbidden' });
    },
    ...over
  };
  return { asked, input };
}

describe('시계 칸의 첫 읽기', () => {
  test('최근 넣은 지역을 안 뒤 오늘의 요약과 목록을, 목록을 안 뒤 값이 있는지를 묻는다', async () => {
    const { asked, input } = dependencies();
    const { days } = await startDay(input, TODAY)(homeResponse());
    expect(asked).toEqual([
      'history',
      'entered',
      `catalog ${TODAY}`,
      `day ${TODAY}`,
      `list ${TODAY}`,
      'states 1'
    ]);
    expect(days).toHaveLength(1);
  });

  // 브라우저 시험은 서버가 실제 시계로 돌아 표본의 오늘과 날이 다르다. 늘 집계의 오늘로 다시 읽는 길을 타므로 나란히 읽는지는 여기서만 본다.
  test('오늘의 읽기는 홈 집계를 받기 전에 모두 시작한다', async () => {
    const { asked, input } = dependencies();
    const loadDay = startDay(input, TODAY);
    await Bun.sleep(0);
    const before = [...asked];
    await loadDay(homeResponse());
    expect(before).toContain('states 1');
    expect(asked).toEqual(before);
  });

  test('홈 집계의 오늘이 시작할 때의 오늘과 다르면 집계의 오늘로 다시 읽는다', async () => {
    const { asked, input } = dependencies();
    const { catalog, days } = await startDay(input, TOMORROW)(homeResponse());
    expect(asked.filter((call) => call.startsWith('catalog'))).toEqual([
      `catalog ${TOMORROW}`,
      `catalog ${TODAY}`
    ]);
    expect(catalog.input.calendarFrom).toBe(TODAY);
    expect(days[0]?.list?.input.closesOn).toBe(TODAY);
  });

  test('오늘 넣을 공고도 내 공고도 없으면 다음 마감일의 공고까지 읽는다', async () => {
    const { asked, input } = dependencies({
      readList: ({ closesOn }) =>
        Promise.resolve(page(closesOn === TODAY ? [] : [openAuction('7', kst(11, 0, TOMORROW))]))
    });
    const { days } = await startDay(input, TODAY)(homeResponse());
    expect(days.map(({ list }) => list?.data?.auctions.length)).toEqual([0, 1]);
    expect(asked.at(-1)).toBe('states 7');
  });

  test('오늘 결과만 남았으면 다음 마감일은 시각별 수만 읽는다', async () => {
    const home = homeResponse({
      openingDay: {
        kind: 'rows',
        day: TODAY,
        rows: [openedRow({ openedAt: kst(10) })]
      } as unknown as ReturnType<typeof homeResponse>['openingDay']
    });
    const { input } = dependencies({ readList: () => Promise.resolve(page([])) });
    const { days } = await startDay(input, TODAY)(home);
    expect(days).toHaveLength(2);
    expect(days[1]?.list).toBeNull();
  });

  test('한 읽기가 실패해도 나머지는 넘기고, 실패한 것은 비워 브라우저가 이어서 부르게 한다', async () => {
    const { input } = dependencies({
      readEntered: () => Promise.reject(new Error('넣은 공고를 읽지 못했다')),
      readList: () => Promise.reject(new Error('목록을 읽지 못했다'))
    });
    const reads = await startDay(input, TODAY)(homeResponse());
    expect(reads.entered).toBeNull();
    expect(reads.days[0]?.summary.data?.totalCount).toBe(1);
    expect(reads.days[0]?.list?.data).toBeNull();
    expect(reads.days[0]?.states).toEqual([]);
  });

  test('사업장이 없는 계정은 오늘의 공고를 묻지 않는다', async () => {
    const { asked, input } = dependencies({ readHistory: () => Promise.resolve(historyOf([])) });
    await startDay(input, TODAY)(homeResponse());
    expect(asked).toEqual(['entered', `catalog ${TODAY}`]);
  });

  test('최근 넣은 지역을 못 읽으면 어느 공고를 셀지 몰라 하루를 묻지 않는다', async () => {
    const { asked, input } = dependencies({ readHistory: () => Promise.reject(new Error('끊김')) });
    const reads = await startDay(input, TODAY)(homeResponse());
    expect(reads.days).toEqual([]);
    expect(asked.some((call) => call.startsWith('day'))).toBe(false);
  });
});
