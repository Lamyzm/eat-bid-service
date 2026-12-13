/**
 * @module 책임: 업체 검색 칸의 검색 갈래(검색 전·찾는 중·실패·찾음)를 정의하고, 그 갈래와 적은 글로 후보 팝업이 빈 자리에 무엇을
 * 말할지 고른다(#251·#873). 갈래를 만드는 쪽은 `useFirmSearch`, 고른 글을 그리는 쪽은 업체 막대다.
 */
import type { FirmOption } from './firm-text';
import { isWholeBusinessNumber } from './firm-search';

export type FirmSearchState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'searching' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'found'; readonly options: readonly FirmOption[] };

/**
 * 후보가 있으면 null이다. 빈 자리 글을 숨긴 채로 그리면 팝업 머리에 빈 띠가 남으므로, 그리는 쪽은 null이면 자리째 빼야 한다.
 */
export function popupEmptyText(search: FirmSearchState, text: string): string | null {
  switch (search.kind) {
    case 'idle':
      return '두 글자 이상 적어 주세요';
    case 'searching':
      return '찾는 중이에요';
    case 'failed':
      return '찾지 못했어요. 잠시 뒤 다시 적어 주세요.';
    case 'found':
      if (search.options.length > 0) return null;
      return isWholeBusinessNumber(text)
        ? '이 사업자번호로 투찰한 업체가 없어요'
        : '그런 업체가 없어요';
  }
}
