/**
 * @module 책임: 넣을 공고 주소의 조건(사업장·참가제한지역·품목) nuqs parser와, 주소 값을 계약 조건으로 좁히는 규칙을 소유한다.
 *
 * 빈 목록은 "그 축을 거르지 않음"이다. 모든 칸을 고른 것과 같은 뜻이라 주소에서 지운다 — 둘을 다르게 두면 같은 화면이 주소 둘을 갖는다.
 */
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import { bidBoardConditionQuerySchema } from '@eatbid/contracts/api/v1/me';
import { parseAsArrayOf, parseAsString, parseAsStringLiteral } from 'nuqs/server';

import type { WorkBoardConditions } from '@/api/account';

export const workSearchParsers = {
  business: parseAsArrayOf(parseAsString).withDefault([]),
  area: parseAsArrayOf(parseAsString).withDefault([]),
  item: parseAsArrayOf(parseAsStringLiteral(AUCTION_ITEM_ATOMS)).withDefault([])
};

export interface WorkSearch {
  readonly business: readonly string[];
  readonly area: readonly string[];
  readonly item: readonly (typeof AUCTION_ITEM_ATOMS)[number][];
}

const shape = bidBoardConditionQuerySchema.shape;

/**
 * 손으로 고친 주소의 틀린 번호는 그 축 전체를 버린다. 서버에 보내면 400이라 화면 전체가 실패가 되고, 번호 일부만 남기면 고르지 않은 조건이
 * 걸린 채 보인다. 남의 사업장 번호는 형식이 맞아 서버까지 가고 서버가 403으로 막는다(화면이 가린 값을 믿지 않는다).
 */
interface IdsSchema {
  safeParse(value: unknown): { success: boolean; data?: readonly string[] | undefined };
}

function idsOrNone(ids: readonly string[], schema: IdsSchema): readonly string[] {
  if (ids.length === 0) return [];
  const parsed = schema.safeParse([...new Set(ids)]);
  return parsed.success && parsed.data !== undefined ? parsed.data : [];
}

export function conditionsOf(search: WorkSearch): WorkBoardConditions {
  return {
    businessIds: idsOrNone(search.business, shape.businessId),
    eligibilityAreaIds: idsOrNone(search.area, shape.eligibilityAreaId),
    items: [...new Set(search.item)]
  };
}

export function hasConditions(conditions: WorkBoardConditions): boolean {
  return (
    conditions.businessIds.length > 0 ||
    conditions.eligibilityAreaIds.length > 0 ||
    conditions.items.length > 0
  );
}

/**
 * 조건 판의 한 칸을 켜고 끈 뒤의 고름이다. 아무것도 고르지 않은 상태는 "모두"라 끄면 나머지 모두를 고른 것이 된다. 결과가 모두와 같으면
 * 빈 목록으로 돌려 주소에서 지운다.
 */
export function nextSelection<Value extends string>(
  all: readonly Value[],
  selected: readonly Value[],
  value: Value,
  checked: boolean
): readonly Value[] {
  const current = new Set(selected.length === 0 ? all : selected);
  if (checked) current.add(value);
  else current.delete(value);
  const next = all.filter((entry) => current.has(entry));
  // 마지막 칸을 끄면 목록이 0건이라 조건 판이 그 칸을 막는다. 막힘을 지나 와도 빈 고름(= 모두)으로 뒤집지 않는다.
  if (next.length === 0) return selected;
  return next.length === all.length ? [] : next;
}
