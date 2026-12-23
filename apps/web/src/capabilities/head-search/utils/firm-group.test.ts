import { describe, expect, test } from 'bun:test';
import type { HeadSearchV1Response } from '@eatbid/contracts/api/v1/search';

import { firmGroup } from './firm-group';
import { EMPTY_HINT, EMPTY_HINT_WITH_FIRMS, panelView } from './panel-view';
import { resultGroups } from './search-options';

const row = (id: number, name: string, auctionCount: number) => ({
  supplierPartyId: String(id),
  name,
  sameName: false,
  lastBidAt: '2026-12-11T01:00:00Z',
  recent: { auctionCount, wonCount: 0, topOrganization: null }
});

const base: HeadSearchV1Response = {
  areas: [],
  organizations: [{ organizationId: '41', name: '도란초등학교', area: null }],
  auctions: [],
  meta: { asOf: '2026-12-16T09:00:00Z' }
};

const five = [
  row(3234, '도란축산', 249),
  row(3235, '도란유통', 12),
  row(3236, '도란푸드', 0),
  row(3237, '도란식품', 3),
  row(3238, '도란상회', 1)
];

describe('머리 찾기 업체 묶음(#1005)', () => {
  test('업체 다섯 줄 뒤에 전체 수를 단 모두 보기 줄이 서고 업체 찾기 주소로 간다', () => {
    const group = firmGroup({ state: 'ready', rows: five, totalCount: 1818 }, ' 도란 ');
    expect(group?.value).toBe('업체');
    expect(group?.items.map((item) => item.label)).toEqual([
      '도란축산',
      '도란유통',
      '도란푸드',
      '도란식품',
      '도란상회',
      '업체 1,818곳 모두 보기'
    ]);
    expect(group?.items[0]?.href).toBe('/firms/3234');
    expect(group?.items[0]?.sub).toBe('넣은 공고 249건');
    expect(group?.items[2]?.sub).toBeNull();
    expect(group?.items.at(-1)?.href).toBe('/firms?q=%EB%8F%84%EB%9E%80');
  });

  test('응답에 업체 묶음이 없거나(플래그 꺼짐) 이용권이 없거나 맞는 업체가 없으면 묶음째 뺀다', () => {
    expect(firmGroup(undefined, '도란')).toBeNull();
    expect(firmGroup({ state: 'no-pass' }, '도란')).toBeNull();
    expect(firmGroup({ state: 'ready', rows: [], totalCount: 0 }, '도란')).toBeNull();
  });

  test('업체 묶음은 학교 다음, 공고번호 앞에 선다', () => {
    const groups = resultGroups(
      { ...base, firms: { state: 'ready', rows: five, totalCount: 5 } },
      '도란'
    );
    expect(groups.map((group) => group.value)).toEqual(['학교', '업체']);
    expect(resultGroups(base, '도란').map((group) => group.value)).toEqual(['학교']);
  });

  test('업체 화면이 열렸을 때만 빈 칸 안내 글에 업체를 더한다', () => {
    expect(panelView('', [], { kind: 'short' }).hint).toBe(EMPTY_HINT);
    expect(panelView('', [], { kind: 'short' }, [], undefined, null, true).hint).toBe(
      EMPTY_HINT_WITH_FIRMS
    );
  });
});
