/**
 * @module 책임: 홈·결과·공고 상세가 함께 쓰는 "고른 사업장" 주소 값의 이름(`biz`)과, 사업장 숫자 id를 고른 차례대로 쉼표로 이은 글을 읽고 쓰는
 * nuqs parser를 소유한다(PDR-0035 결정 2, #1177). 세 화면이 같은 이름을 써야 화면을 옮겨도 고른 사업장이 이어진다.
 */
import { bidBoardBusinessFilterSchema } from '@eatbid/contracts/api/v1/me';
import { createParser } from 'nuqs/server';

/**
 * 결과 화면이 쓰던 이름을 그대로 잇는다. 옛 주소의 사업장 하나(`biz=7`)는 한 곳을 고른 값으로 읽혀 깨지지 않는다. 값은 등록 사업장의 숫자
 * id이고 이름을 싣지 않는다(AGENTS 2).
 */
export const BUSINESS_IDS_SEARCH_KEY = 'biz';

const SEPARATOR = ',';

/**
 * 주소 글을 고른 차례의 사업장 id 목록으로 읽는다. 비었거나 하나라도 형식이 틀리면 null(사업장 전체)이다 — 손으로 고친 주소의 틀린 값을
 * 서버에 보내면 400이라 화면 전체가 실패가 되므로 축째 버린다(`results-search.ts`와 같은 규칙). 같은 id가 다시 오면 처음 자리만 남긴다.
 * 남의 사업장 번호는 형식이 맞아 서버까지 가고 서버가 403으로 막는다(화면이 가린 값을 믿지 않는다).
 */
export function parseBusinessIds(text: string): readonly string[] | null {
  if (text.trim() === '') return null;
  const ids = [...new Set(text.split(SEPARATOR).map((part) => part.trim()))];
  const parsed = bidBoardBusinessFilterSchema.safeParse(ids);
  return parsed.success && parsed.data !== undefined ? parsed.data : null;
}

/** 고른 차례를 지켜 잇는다. 차례가 곧 뜻이다 — 공고 상세는 처음 고른 사업장을 결론·숫자 카드의 기준으로 쓴다. */
export function serializeBusinessIds(ids: readonly string[]): string {
  return ids.join(SEPARATOR);
}

/**
 * 화면이 `useQueryState(BUSINESS_IDS_SEARCH_KEY, businessIdsParser)`로 쓰는 parser다. 사업장 전체는 기본값이라 주소에서 빼고(null),
 * 같은 사업장을 다른 차례로 고른 값은 다른 값으로 본다.
 */
export const businessIdsParser = createParser<readonly string[]>({
  parse: parseBusinessIds,
  serialize: serializeBusinessIds,
  eq: (left, right) =>
    left.length === right.length && left.every((id, index) => id === right[index])
});
