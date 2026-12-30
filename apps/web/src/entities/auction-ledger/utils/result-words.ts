/**
 * @module 책임: 결과 화면과 공고 상세의 상태·값 없음 까닭·결론 표지를 화면 낱말(docs/product/ui-words.md)로 옮기는 표를 한 곳에 둔다. 띠·칸·줄이
 * 같은 상태를 다른 말로 부르지 않게 한다.
 */
import type { ResultState } from '@/entities/auction-ledger/utils/ledger-result';

export const STATE_WORD: Readonly<Record<ResultState, string>> = {
  won: '낙찰',
  above: '하한 위',
  below: '하한미달',
  failed: '유찰',
  unknown: '결과 모름'
};

export const NO_VALUE_WORD: Readonly<
  Record<'outside-pass' | 'not-computed' | 'not-offered', string>
> = {
  'outside-pass': '이용권 없음',
  'not-computed': '계산 전',
  'not-offered': '값 없음'
};
