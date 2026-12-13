import { describe, expect, test } from 'bun:test';

import { popupEmptyText } from './firm-search-popup';

const option = { firmId: '7', name: '가나식품', businessNumber: null, latest: null };

describe('업체 검색 후보 팝업의 빈 자리 글', () => {
  test('검색 전·찾는 중·실패는 적은 글과 상관없이 갈래마다 정해진 글이다', () => {
    expect(popupEmptyText({ kind: 'idle' }, '가')).toBe('두 글자 이상 적어 주세요');
    expect(popupEmptyText({ kind: 'searching' }, '1234567890')).toBe('찾는 중이에요');
    expect(popupEmptyText({ kind: 'failed' }, '가나')).toBe(
      '찾지 못했어요. 잠시 뒤 다시 적어 주세요.'
    );
  });

  test('찾았는데 후보가 없으면 사업자번호 전부를 적었는지로 가르고, 후보가 있으면 글이 없다', () => {
    const none = { kind: 'found', options: [] } as const;
    expect(popupEmptyText(none, '123-45-67890')).toBe('이 사업자번호로 투찰한 업체가 없어요');
    expect(popupEmptyText(none, '가나')).toBe('그런 업체가 없어요');
    expect(popupEmptyText({ kind: 'found', options: [option] }, '가나')).toBeNull();
  });
});
