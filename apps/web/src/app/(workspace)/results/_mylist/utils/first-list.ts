/** @module 책임: 접은 칸이 읽는 목록(거르지 않은 첫 쪽, 건수 없이)을 정한다. 서버의 첫 읽기와 브라우저의 조회가 같은 캐시 자리를 쓴다. */
import type { ResultAuctionList } from '@/api/account';

export const FIRST_LIST: ResultAuctionList = { filter: { kind: 'all' }, q: '', counts: false };
