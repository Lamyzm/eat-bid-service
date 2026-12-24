/**
 * @module 책임: `내 지역 최근 낙찰`(`/results/others`) 주소의 사업장 하나를 읽는 nuqs parser와, 그 값을 계약 조건으로 좁히는 규칙을 소유한다.
 * 결과 첫 화면의 주소 상태는 `board-search.ts`가 갖는다.
 */
import { myAuctionLedgerConditionQuerySchema } from '@eatbid/contracts/api/v1/me';
import { parseAsString } from 'nuqs/server';

export const resultsSearchParsers = {
  /** 고른 사업장 id 하나. 없으면 계정의 모든 사업장이다. */
  biz: parseAsString
};

export interface ResultsSearch {
  readonly biz: string | null;
}

/**
 * 손으로 고친 주소의 틀린 값은 버린다. 서버에 보내면 400이라 화면 전체가 실패가 된다. 남의 사업장 번호는 형식이 맞아 서버까지 가고
 * 서버가 403으로 막는다(화면이 가린 값을 믿지 않는다).
 */
export function businessIdsOf(search: ResultsSearch): readonly string[] {
  if (search.biz === null) return [];
  const parsed = myAuctionLedgerConditionQuerySchema.shape.businessId.safeParse([search.biz]);
  return parsed.success && parsed.data !== undefined ? parsed.data : [];
}
