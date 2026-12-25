/** @module 책임: 값 배정 화면 주소의 탭·달·지역·사업장·`두 곳 이상 연 공고만`을 nuqs parser로 읽는 이름과 기본값, 그리고 조회 입력으로 바꾸는 규칙을 소유한다. */
import { parseAsBoolean, parseAsStringLiteral, createParser } from 'nuqs/server';

import type { OperatorValueOrderBoardInput, OperatorValueOrderNoticesInput } from '@/api/operator';

export const VALUE_ORDER_TABS = ['business', 'notice', 'area'] as const;
export type ValueOrderTab = (typeof VALUE_ORDER_TABS)[number];

/** 주소를 손으로 고쳐 계약이 400으로 막을 값이 되면 없는 것으로 읽는다. 화면이 오류로 바뀌는 대신 거르지 않은 표가 선다. */
function matching(pattern: RegExp) {
  return createParser({
    parse: (value: string) => (pattern.test(value) ? value : null),
    serialize: (value: string) => value
  });
}

const id = matching(/^[1-9]\d{0,17}$/u);

export const valueOrderSearchParsers = {
  tab: parseAsStringLiteral(VALUE_ORDER_TABS).withDefault('business'),
  month: matching(/^20\d{2}-(?:0[1-9]|1[0-2])$/u),
  area: id,
  business: id,
  multiple: parseAsBoolean.withDefault(false)
};

export interface ValueOrderSearch {
  readonly tab: ValueOrderTab;
  readonly month: string | null;
  readonly area: string | null;
  readonly business: string | null;
  readonly multiple: boolean;
}

/** 지역은 사업장 표에서만 서버가 좁힌다. 나머지 두 탭은 달 전체의 요약과 지역 줄만 읽으므로 같은 답을 다시 쓴다. */
export function boardInputOf(search: ValueOrderSearch): OperatorValueOrderBoardInput {
  return { month: search.month, areaId: search.tab === 'business' ? search.area : null };
}

export function noticesInputOf(search: ValueOrderSearch): OperatorValueOrderNoticesInput {
  return {
    month: search.month,
    areaId: search.area,
    businessId: search.business,
    multipleOnly: search.multiple
  };
}

/** 탭을 바꾸면 고른 사업장을 푼다. 사업장으로 좁힌 표는 사업장 줄을 눌러 들어온 자리라서 다른 탭까지 따라가지 않는다. */
export function tabChange(tab: ValueOrderTab) {
  return { tab, business: null };
}

/** 사업장 줄을 누르면 그 사업장이 연 공고가 빠짐없이 나와야 하므로 다른 거르기를 함께 푼다. */
export function businessPick(business: string) {
  return { tab: 'notice' as const, business, area: null, multiple: null };
}

/** 지역 줄도 같다. 그 지역 공고가 빠짐없이 나온다. */
export function areaPick(area: string) {
  return { tab: 'notice' as const, area, business: null, multiple: null };
}
