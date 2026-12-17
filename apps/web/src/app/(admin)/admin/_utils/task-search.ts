/**
 * @module 책임: 할 일 화면 주소의 종류·쪽(`?kind=&page=`)을 nuqs parser로 읽는 이름과, 묶음 머리 수·쪽 넘김이 가는 같은 화면 주소를 소유한다(#701).
 *
 * 기본값(전 종류·첫 쪽)은 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다.
 */
import { createSerializer, parseAsInteger, parseAsStringLiteral } from 'nuqs/server';

import { type OperatorTaskKind, operatorTaskKindSchema } from '@/api/operator';

/** 주소가 받는 종류는 계약의 종류 그대로다. 손으로 옮겨 적으면 종류가 늘 때 주소만 모르는 종류가 생긴다. */
export const taskSearchParsers = {
  kind: parseAsStringLiteral(operatorTaskKindSchema.options),
  page: parseAsInteger.withDefault(1)
};

/** 주소의 쪽 번호가 1보다 작으면 첫 쪽이다. 계약이 1 미만을 400으로 막기 전에 화면이 바로잡는다. */
export function normalizePage(page: number): number {
  return Number.isInteger(page) && page >= 1 ? Math.min(page, 10_000) : 1;
}

const serialize = createSerializer(taskSearchParsers);

export type TaskRoute = '/admin' | `/admin?${string}`;

/** 종류 하나의 전체 목록(그 쪽) 주소다. 종류가 없으면 할 일 첫 화면이다. */
export function taskListHref(kind: OperatorTaskKind | null, page = 1): TaskRoute {
  const query = serialize({ kind, page: page === 1 ? null : page });
  return query === '' ? '/admin' : (`/admin${query}` as TaskRoute);
}
