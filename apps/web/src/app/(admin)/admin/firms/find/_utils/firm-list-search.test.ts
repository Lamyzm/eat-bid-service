import { describe, expect, test } from 'bun:test';
import { createLoader } from 'nuqs/server';

import { placeKey } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';

import { ROWS, firmListSearchParsers, withFirstRows } from './firm-list-search';

const read = createLoader(firmListSearchParsers);

describe('업체 찾기 주소', () => {
  test('적지 않은 것은 처음 조건으로 읽는다', () => {
    expect(read('')).toEqual({
      group: 'both',
      place: null,
      view: 'list',
      sort: null,
      shown: [],
      contact: [],
      phone: false,
      q: '',
      rows: ROWS
    });
  });

  test('고른 곳, 순서, 다시 보이게 한 까닭을 그대로 읽는다', () => {
    const place = placeKey('901', '곡류');
    const query = new URLSearchParams({
      place,
      sort: 'bids.desc',
      shown: 'customer,inactive',
      view: 'dots'
    });
    expect(read(query)).toMatchObject({
      place,
      sort: { key: 'bids', descending: true },
      shown: ['customer', 'inactive'],
      view: 'dots'
    });
    expect(read(`?place=${encodeURIComponent(placeKey(null, 'unknown'))}`).place).toBe('0.unknown');
  });

  test('손으로 고쳐 없는 값이 되면 고르지 않은 것으로 읽는다', () => {
    expect(read('?place=901.없는품목&sort=bids.up&group=none&view=map&rows=-3')).toMatchObject({
      place: null,
      sort: null,
      group: 'both',
      view: 'list',
      rows: ROWS
    });
  });

  test('없앤 열로 세운 주소를 저장해 두었으면 처음 순서로 연다', () => {
    expect(read('?group=all&view=table&sort=below.desc')).toMatchObject({
      group: 'all',
      view: 'table',
      sort: null
    });
  });

  test('다른 업체가 나오게 바꾸면 늘린 줄이 처음으로 돌아가고 순서만 바꾸면 남는다', () => {
    expect(withFirstRows({ group: 'all' })).toEqual({ group: 'all', rows: null });
    expect(withFirstRows({ sort: null })).toEqual({ sort: null });
    expect(withFirstRows({ rows: 30 })).toEqual({ rows: 30 });
  });
});
