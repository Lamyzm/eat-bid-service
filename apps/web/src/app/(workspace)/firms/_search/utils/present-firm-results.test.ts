import { describe, expect, test } from 'bun:test';
import type { FirmSearchV1Response } from '@eatbid/contracts/api/v1/firms';

import { presentFirmResults } from './present-firm-results';

type Ready = Extract<FirmSearchV1Response, { state: 'ready' }>;

const row = (id: number, name: string, sameName: boolean) => ({
  supplierPartyId: String(id),
  name,
  sameName,
  lastBidAt: id === 3 ? '2025-03-08T01:00:00Z' : '2026-12-11T01:00:00Z',
  recent: {
    auctionCount: 1972,
    wonCount: 168,
    topOrganization:
      id === 3 ? null : { organizationId: '41', name: '가람초등학교', type: 'school' }
  }
});

const ready: Ready = {
  state: 'ready',
  rows: [row(1, '가람푸드', true), row(2, '가람푸드시스템', false), row(3, '새가람푸드', false)],
  sameNameCount: 1,
  totalCount: 1818,
  nextCursor: '3',
  quota: { day: '2026-12-16', used: 12, limit: 100 },
  meta: {
    asOf: '2026-12-16T09:00:00Z',
    lineage: {
      buildId: '5285',
      sourceReleaseId: null,
      calcVersion: null,
      computedAt: null,
      coverage: null,
      regionScheme: null
    }
  }
};

describe('업체 찾기 결과 표(#1005)', () => {
  test('이름 같은 업체를 머리 단 첫 묶음으로 떼고 나머지는 서버 순서 그대로 둔다', () => {
    const view = presentFirmResults('가람푸드', ready);
    expect(view.totalNumber).toBe('1,818');
    expect(view.groups.map((group) => [group.title, group.rows.map((r) => r.name)])).toEqual([
      ['이름 같은 업체 1곳', ['가람푸드']],
      ['이름에 든 업체', ['가람푸드시스템', '새가람푸드']]
    ]);
  });

  test('줄은 업체 상세로 가고 다른 해 투찰은 연도까지, 학교가 없으면 비운다', () => {
    const [first, , third] = presentFirmResults('가람푸드', ready).groups.flatMap(
      (group) => group.rows
    );
    expect(first?.href).toBe('/firms/1');
    expect(first?.auctionText).toBe('1,972건');
    expect(first?.lastBidText).toBe('12-11');
    expect(third?.lastBidText).toBe('2025-03-08');
    expect(third?.school).toBeNull();
  });

  test('다음 쪽 주소는 검색어와 커서를 싣고 오늘 찾은 횟수를 한 줄로 말한다', () => {
    const view = presentFirmResults('가람푸드', ready);
    expect(view.nextHref).toBe('/firms?q=%EA%B0%80%EB%9E%8C%ED%91%B8%EB%93%9C&cursor=3');
    expect(view.quotaText).toBe('오늘 12번 찾았어요. 하루 100번까지 찾을 수 있어요.');
    expect(presentFirmResults('가람푸드', { ...ready, nextCursor: null }).nextHref).toBeNull();
  });

  test('이름 같은 업체가 없으면 묶음 머리를 두지 않는다', () => {
    const view = presentFirmResults('푸드', {
      ...ready,
      sameNameCount: 0,
      rows: ready.rows.map((entry) => ({ ...entry, sameName: false }))
    });
    expect(view.groups.map((group) => group.title)).toEqual([null]);
  });
});
