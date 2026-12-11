/** @module 책임: 종류 하나의 할 일 목록에서 쪽을 넘기면 같은 화면의 `?kind=&page=` 주소로 간다(#701). 쪽은 주소가 소유한다. */
'use client';

import { useRouter } from 'next/navigation';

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
  const router = useRouter();
  return (
    <TablePagination
      page={page}
      pageSize={pageSize}
      total={total}
      unit='곳'
      onPage={(next) => router.push(taskListHref(kind, next))}
    />
  );
}
