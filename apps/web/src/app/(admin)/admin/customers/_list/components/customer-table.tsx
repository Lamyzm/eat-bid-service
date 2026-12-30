/**
 * @module 책임: 고객 목록 한 쪽을 표로 그린다(admin-area §7 줄) — 열은 `customer-columns`가 정하고, 이 모듈은 TanStack 표를 주소의 정렬에
 * 묶고 사업장을 모두 펼친 줄을 그 고객 바로 아래에 둔다. 고객·만료일 머리글을 누르면 주소의 정렬이 바뀐다.
 */
'use client';

import { getCoreRowModel, type OnChangeFn, type SortingState } from '@tanstack/react-table';
import { useMemo } from 'react';

import type { CustomerSort } from '@/app/(admin)/admin/customers/_utils/customer-search';
import { DataTable, useDataTable } from '@/shared/ui/data-table';

import { sortingOf, sortOfSorting } from '../utils/column-sort';
import { BusinessGrid } from './business-cells';
import {
  CUSTOMER_COLUMNS,
  CustomerRowContext,
  panelIdOf,
  type CustomerRowView
} from './customer-columns';

interface CustomerTableProps {
  readonly view: CustomerRowView;
  readonly sort: CustomerSort;
  readonly onSort: (sort: CustomerSort) => void;
}

export function CustomerTable({ view, sort, onSort }: CustomerTableProps) {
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
  return (
    <CustomerRowContext value={view}>
      <DataTable
        table={table}
        className='table-fixed'
        aria-label='고객'
        rowProps={(row) => ({
          'data-state': view.selected.has(row.original.workspaceId) ? 'selected' : undefined,
          // `has-aria-expanded`는 공용 줄이 펼친 단추를 품을 때 칠하는 바탕이다. 접힌 단추(`aria-expanded=false`)도 품는 이 표에서는 끈다.
          className:
            'h-17 border-line has-aria-expanded:bg-transparent hover:bg-surface has-aria-expanded:hover:bg-surface data-[state=selected]:bg-brand-weak/40'
        })}
        renderBelow={(row) =>
          view.openId === row.original.workspaceId ? (
            <div className='-mx-2 -my-2 bg-surface px-5 py-4.5'>
              <BusinessGrid
                id={panelIdOf(row.original)}
                businesses={row.original.businesses ?? []}
                nameOfWorkspace={view.nameOfWorkspace}
                customerName={view.nameOf(row.original)}
              />
            </div>
          ) : null
        }
      />
    </CustomerRowContext>
  );
}
