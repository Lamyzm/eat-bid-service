import { describe, expect, test } from 'bun:test';

import { parseRecentPlaces, RECENT_LIMIT, withRecentPlace, type RecentPlace } from './recent-place';

const place = (id: number, kind: RecentPlace['kind'] = 'school'): RecentPlace => ({
  kind,
  id: String(id),
  label: `가온${id}초등학교`,
  detail: null
});

describe('최근 찾은 것 목록(#1326)', () => {
  test('방금 고른 곳이 맨 앞에 서고 다섯 곳까지만 남는다', () => {
    const places = [1, 2, 3, 4, 5, 6].reduce<readonly RecentPlace[]>(
      (held, id) => withRecentPlace(held, place(id)),
      []
    );
    expect(places.map((entry) => entry.id)).toEqual(['6', '5', '4', '3', '2']);
    expect(places).toHaveLength(RECENT_LIMIT);
  });

  test('다시 고른 곳은 두 번 서지 않고 앞으로 오며 번호가 같아도 종류가 다르면 다른 곳이다', () => {
    const places = withRecentPlace([place(1), place(2), place(2, 'firm')], place(2));
    expect(places.map((entry) => [entry.kind, entry.id])).toEqual([
      ['school', '2'],
      ['school', '1'],
      ['firm', '2']
    ]);
  });

  test('저장된 글이 없거나 깨졌거나 꼴이 다르면 빈 목록으로 읽는다', () => {
    expect(parseRecentPlaces(null)).toEqual([]);
    expect(parseRecentPlaces('{')).toEqual([]);
    expect(parseRecentPlaces('[{"kind":"menu","id":"1"}]')).toEqual([]);
    expect(parseRecentPlaces(JSON.stringify([{ ...place(1), id: '../admin' }]))).toEqual([]);
    expect(parseRecentPlaces(JSON.stringify([place(1)]))).toEqual([place(1)]);
  });
});
