/** @module 책임: 펼친 `그달 낙찰` 칸이 읽는 목록(낙찰한 공고)을 정한다. 미리 읽기와 펼친 칸이 같은 캐시 자리를 쓴다. */
import type { ResultAuctionList } from '@/api/account';

export const WON_LIST: ResultAuctionList = {
  filter: { kind: 'result', result: 'won' },
  q: '',
  counts: false
};
