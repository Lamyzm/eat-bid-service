/**
 * @module 책임: 고객 목록 한 쪽을 표로 그린다(admin-area §7 줄) — 열은 `customer-columns`가 정하고, 이 모듈은 TanStack 표를 주소의 정렬에
 * 묶고 줄 색(고른 줄·오늘 연장·새 고객)을 고른다. 고객 번호·고객·만료일 머리글을 누르면 주소의 정렬이 바뀐다.
 */
'use client';

import { getCoreRowModel, type OnChangeFn, type SortingState } from '@tanstack/react-table';
import { useMemo, useState } from 'react';

import type { OperatorCustomerSummary } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { DataTable, useDataTable } from '@/shared/ui/data-table';
import type { CustomerSort } from '@/app/(admin)/admin/customers/_utils/customer-search';
import { sortingOf, sortOfSorting } from '../utils/column-sort';
import { CUSTOMER_COLUMNS, CustomerCellContext, type CustomerCellView } from './customer-columns';

type CustomerTableProps = Omit<CustomerCellView, 'dismissed' | 'onDismissed'> & {
  readonly sort: CustomerSort;
  readonly onSort: (sort: CustomerSort) => void;
};

export function CustomerTable({ sort, onSort, ...view }: CustomerTableProps) {
  // 이 화면에서 새 고객에서 뺀 줄과 그 시각이다. 다시 읽은 줄은 새 고객이 아니지만 누른 자리에 `확인함`을 남긴다(admin-area §5).
  const [dismissed, setDismissed] = useState<ReadonlyMap<string, string>>(new Map());
  const data = useMemo(() => [...view.items], [view.items]);
  const sorting = sortingOf(sort);
  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const next = sortOfSorting(typeof updater === 'function' ? updater(sorting) : updater);
    if (next !== null && next !== sort) onSort(next);
  };
  const table = useDataTable({
    data,
    columns: CUSTOMER_COLUMNS,
    getRowId: (customer) => customer.workspaceId,
    getCoreRowModel: getCoreRowModel(),
    state: { sorting },
    onSortingChange,
    // 정렬은 서버가 쪽을 나누기 전에 한다. 한 쪽 안에서만 다시 늘어놓으면 다른 쪽의 고객이 빠진 채 정렬된 것처럼 보인다.
    manualSorting: true,
    enableMultiSort: false,
    enableSortingRemoval: false,
    sortDescFirst: false
  });
  const rowClass = (customer: OperatorCustomerSummary) =>
    cn(
      // 고른 줄은 연한 파랑이라 회색 줄 단추가 배경에 묻히지 않는다(시안 ③).
      'h-14 border-line data-[state=selected]:bg-brand-weak/40',
      view.extendedOf(customer) !== null &&
        'bg-brand-weak/40 shadow-[inset_3px_0_0_var(--color-brand)]',
      customer.isNew && 'bg-caution-weak/40'
    );
  return (
    <CustomerCellContext
      value={{
        ...view,
        dismissed,
        onDismissed: (workspaceId, at) =>
          setDismissed((current) => new Map(current).set(workspaceId, at))
      }}
    >
      <DataTable
        table={table}
        className='text-body'
        aria-label='고객'
        rowProps={(row) => ({
          'data-state': view.selected.has(row.original.workspaceId) ? 'selected' : undefined,
          className: rowClass(row.original)
        })}
      />
    </CustomerCellContext>
  );
}
