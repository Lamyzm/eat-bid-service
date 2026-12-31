import type { MyBidHistorySummaryV1Response } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';
import { createLoader } from 'nuqs/server';

import type { OpenAuctionSummaryV1Response } from '@/api/auctions';
import { presentFilter } from '@/entities/open-notice/utils/notice-filter';
import { listInputOf } from '@/entities/open-notice/utils/notice-input';
import { noticeSearchParsers } from '@/entities/open-notice/utils/notice-search';
import { buildWorkRoute } from '@/routing/work';

import { daySummary } from '@/app/(workspace)/home/__fixtures__/notices';
import { isBehind } from '@/app/(workspace)/home/_utils/intake-mark';
import { dayAhead, dayFilter, dayListInput, daySummaryInput, noticesBuilt } from './day-input';

const TODAY = '2026-11-23';
const area = (codeValueId: string, code: string, label: string) => ({
  codeValueId,
  code,
  scheme: 'eat:eligibility-area',
  label
});
const GIMHAE = area('101', '15001', '경남/김해시');
const GYEONGNAM = area('100', '15000', '경남/전체');

const catalog = {
  ...daySummary({ total: 1240 }),
  facets: {
    ...daySummary({ total: 1240 }).facets,
    eligibilityAreas: [GIMHAE, GYEONGNAM].map((entry) => ({ area: entry, count: 9 }))
  }
} as unknown as OpenAuctionSummaryV1Response;

const history = {
  total: {
    state: 'counted',
    noticeCount: 312,
    areas: [{ area: GIMHAE, count: 184 }],
    items: [{ itemCodeValueId: '8801', item: '육류', count: 240 }]
  },
  businesses: []
} as unknown as MyBidHistorySummaryV1Response;

describe('하루의 공고를 묻는 말', () => {
  test('홈이 묻는 오늘 공고는 넣을 공고 화면에서 오늘을 골랐을 때와 같은 조건이다', async () => {
    const work = buildWorkRoute({ closing: { day: TODAY } });
    const search = await createLoader(noticeSearchParsers)(new URLSearchParams(work.split('?')[1]));
    const { filter } = presentFilter(search, TODAY, catalog, history);
    const home = dayListInput(dayFilter(TODAY, TODAY, catalog, history));
    expect(home).toEqual(listInputOf(filter));
    expect(home).toMatchObject({ closesOn: TODAY, items: ['육류'] });
    expect(home.eligibilityArea).toContain('101');
  });

  test('요약도 같은 조건으로 그날을 센다', () => {
    const filter = dayFilter('2026-11-24', TODAY, catalog, history);
    expect(daySummaryInput(filter)).toMatchObject({
      ...dayListInput(filter),
      facetDay: '2026-11-24'
    });
  });

  test('하한율을 모르는 공고는 어느 하한율을 골라도 남으므로 하한율 88% 수에서 뺀다', () => {
    const read = dayAhead(
      TODAY,
      daySummary({
        total: 9,
        floor88: 3,
        floorUnknown: 1,
        build: '42',
        hours: { 14: 9 },
        days: [
          { day: TODAY, count: 9 },
          { day: '2026-11-25', count: 2 }
        ]
      })
    );
    expect(read?.summary).toMatchObject({ day: TODAY, floor88Count: 2 });
    expect(read?.summary.closingHours[14]).toBe(9);
    expect(read?.nextDay).toBe('2026-11-25');
    expect(read?.built.builds).toEqual({ notices: '42' });
  });

  test('새 공고 build가 보이면 뒤처졌고, 결과만 새로 들어왔으면 그대로다', () => {
    const lane = { state: 'fresh', lastPublishedAt: null, runningSince: null } as const;
    const isOld = (openAuctionBuildId: string, roundSummaryBuildId: string) =>
      isBehind(noticesBuilt(daySummary({ total: 9, build: '41' })), {
        asOf: '2026-11-23T03:00:00Z',
        notices: lane,
        results: lane,
        visible: { openAuctionBuildId, roundSummaryBuildId, resultsThrough: '2026-11-23T02:59:00Z' }
      });
    expect(isOld('42', '100')).toBe(true);
    expect(isOld('41', '101')).toBe(false);
  });

  test('칸마다의 수를 싣지 않은 답에서는 하루를 세지 않는다', () => {
    const { facets: _, ...bare } = daySummary({ total: 9 });
    expect(dayAhead(TODAY, bare as OpenAuctionSummaryV1Response)).toBeNull();
  });
});
