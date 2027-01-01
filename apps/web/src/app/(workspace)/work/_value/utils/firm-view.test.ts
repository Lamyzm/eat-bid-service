import { describe, expect, test } from 'bun:test';

import { firmPlace, firmView } from './firm-view';

describe('사업장별 추천을 여는 자리', () => {
  test('한 곳이면 두지 않고, 두세 곳이면 목록 위의 이름, 네 곳부터는 표가 있는 칸이다', () => {
    expect([0, 1, 2, 3, 4, 14].map((count) => firmPlace(count))).toEqual([
      'none',
      'none',
      'names',
      'names',
      'table',
      'table'
    ]);
  });

  test('등록한 사업장을 못 읽었으면 칸을 두어 그 자리에서 다시 읽게 한다', () => {
    expect(firmPlace(null)).toBe('table');
  });
});

describe('펼친 모습', () => {
  test('네 곳 이상이면 표가 먼저이고, 사업장을 고르면 그 목록에서 표로 돌아간다', () => {
    expect(firmView('table', ['1', '2', '3', '4'], null)).toEqual({ kind: 'table' });
    expect(firmView('table', ['1', '2', '3', '4'], '3')).toEqual({
      kind: 'firm',
      businessId: '3',
      back: 'table'
    });
  });

  test('머리에서 빠진 사업장이 주소에 남아 있으면 표를 보인다', () => {
    expect(firmView('table', ['1', '2'], '3')).toEqual({ kind: 'table' });
  });

  test('머리에서 한 곳만 골랐으면 표 없이 그 사업장의 목록이고 첫 화면으로 돌아간다', () => {
    expect(firmView('table', ['2'], null)).toEqual({ kind: 'firm', businessId: '2', back: 'list' });
  });

  test('사업장을 못 읽었으면 없는 사업장의 목록 대신 표의 자리를 연다', () => {
    expect(firmView('table', [], null)).toEqual({ kind: 'table' });
    expect(firmView('table', [], '3')).toEqual({ kind: 'table' });
  });

  test('두세 곳이면 누른 사업장의 목록이고, 주소에 없으면 첫 사업장이다', () => {
    expect(firmView('names', ['1', '2', '3'], '2')).toEqual({
      kind: 'firm',
      businessId: '2',
      back: 'list'
    });
    expect(firmView('names', ['1', '2', '3'], null)).toEqual({
      kind: 'firm',
      businessId: '1',
      back: 'list'
    });
  });
});
