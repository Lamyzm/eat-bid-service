import { describe, expect, test } from 'bun:test';

import { loadFirmSearch } from './load-firm-search';

const never = () => {
  throw new Error('두 글자 아래는 서버를 부르지 않는다');
};

describe('업체 찾기 로더(#1005)', () => {
  test('빈 검색어와 한 글자는 서버를 부르지 않는다', async () => {
    expect(await loadFirmSearch({ q: undefined, cursor: undefined, search: never })).toEqual({
      kind: 'idle',
      q: ''
    });
    expect(await loadFirmSearch({ q: ' 가 ', cursor: undefined, search: never })).toEqual({
      kind: 'short',
      q: '가'
    });
  });

  test('오늘 횟수를 다 쓰면 한도 상태이고 꼴이 틀린 커서는 첫 쪽으로 읽으며 주로 낸 지역을 함께 묻는다', async () => {
    let asked: unknown = null;
    const view = await loadFirmSearch({
      q: '푸드',
      cursor: '0x1',
      search: async (input) => {
        asked = input;
        return { kind: 'limit' };
      }
    });
    expect(view).toEqual({ kind: 'limit', q: '푸드' });
    expect(asked).toEqual({ q: '푸드', include: ['main-area', 'collected'] });
  });

  test('사라진 커서는 첫 쪽으로 다시 읽는다', async () => {
    const asked: unknown[] = [];
    const view = await loadFirmSearch({
      q: '푸드',
      cursor: '77',
      search: async (input) => {
        asked.push(input);
        return input.cursor === undefined
          ? { kind: 'page', response: { state: 'no-pass' } }
          : { kind: 'stale-cursor' };
      }
    });
    expect(asked).toEqual([
      { q: '푸드', cursor: '77', include: ['main-area', 'collected'] },
      { q: '푸드', include: ['main-area', 'collected'] }
    ]);
    expect(view.kind).toBe('no-pass');
  });

  test('이용권이 없으면 업체 조회 없음 상태다', async () => {
    const view = await loadFirmSearch({
      q: '푸드',
      cursor: '77',
      search: async () => ({ kind: 'page', response: { state: 'no-pass' } })
    });
    expect(view).toEqual({ kind: 'no-pass', q: '푸드' });
  });
});
