/** @module 책임: 종류 하나의 할 일 목록에서 페이지 이동 링크가 같은 화면의 `?kind=&page=` 주소를 가리키게 한다(#701, #879). 페이지는 주소가 소유한다. */
'use client';

import type { OperatorTaskKind } from '@/api/operator';
import { TablePagination } from '@/shared/ui/table-pagination';

import { taskListHref } from '@/app/(admin)/admin/_utils/task-search';

interface TaskPaginationProps {
  readonly kind: OperatorTaskKind;
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export function TaskPagination({ kind, page, pageSize, total }: TaskPaginationProps) {
  return (
    <TablePagination
      page={page}
      pageSize={pageSize}
      total={total}
      unit='곳'
      hrefFor={(next) => taskListHref(kind, next)}
    />
  );
}
