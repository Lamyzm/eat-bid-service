/**
 * @module 책임: 고객 표 머리글의 정렬과 주소의 `sort`를 서로 옮긴다 — 정렬은 서버가 쪽을 나누기 전에 하므로 표는 주소의 값을 보여 주기만
 * 하고, 머리글을 누르면 주소를 바꾼다. 서버 정렬은 열마다 방향이 하나라 같은 머리글을 다시 눌러도 방향이 뒤집히지 않는다.
 */
import type { SortingState } from '@tanstack/react-table';

import type { CustomerSort } from '@/app/(admin)/admin/customers/_utils/customer-search';

/** 머리글로 고를 수 있는 정렬이다. 열 id가 곧 주소의 `sort` 값이다. `가입 최근 순`은 맞는 열이 없어 정렬 고르기에만 있다. */
export const SORTABLE_COLUMNS = ['number', 'name', 'ends'] as const;

type SortableColumn = (typeof SORTABLE_COLUMNS)[number];

function isSortableColumn(id: string): id is SortableColumn {
  return (SORTABLE_COLUMNS as readonly string[]).includes(id);
}

/** 서버가 세 정렬을 모두 오름차순(번호 작은 순·이름 가나다순·만료일 가까운 순)으로 낸다. */
export function sortingOf(sort: CustomerSort): SortingState {
  return isSortableColumn(sort) ? [{ id: sort, desc: false }] : [];
}

/** 머리글을 누른 뒤의 정렬을 주소의 `sort`로 옮긴다. 정렬할 열이 없으면(지금 정렬을 다시 눌러 풀린 때) 바꾸지 않는다. */
export function sortOfSorting(next: SortingState): CustomerSort | null {
  const first = next[0];
  return first !== undefined && isSortableColumn(first.id) ? first.id : null;
}
