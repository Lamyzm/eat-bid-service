/** @module 책임: 업체마다 센 수를 모두 표로 그리고, 머리글을 누르면 주소의 순서를 바꾼다. 세우는 일은 목록과 같은 셈이 이미 했다(#1676). */
'use client';

import { getCoreRowModel, type OnChangeFn, type SortingState } from '@tanstack/react-table';
import { useMemo } from 'react';

import {
  FIRM_SORT_KEYS,
  type FirmSort
} from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';
import { DataTable, useDataTable } from '@/shared/ui/data-table';

import type { FirmRow } from '../utils/firm-rows';
import { firmColumns } from './firm-columns';

interface FirmTableProps {
  readonly rows: readonly FirmRow[];
  readonly sort: FirmSort;
  readonly onSort: (sort: FirmSort) => void;
  readonly periodName: string;
  readonly showPlace: boolean;
  /** 연락 조건으로 걸렀으면 연락한 날과 연락할 날도 보인다. */
  readonly showContact: boolean;
  readonly showRecommendable: boolean;
}

export function FirmTable({
  rows,
  sort,
  onSort,
  periodName,
  showPlace,
  showContact,
  showRecommendable
}: FirmTableProps) {
  const data = useMemo(() => [...rows], [rows]);
  const columns = useMemo(
    () => firmColumns({ periodName, showPlace, showContact, showRecommendable }),
    [periodName, showPlace, showContact, showRecommendable]
  );
  const sorting: SortingState = [{ id: sort.key, desc: sort.descending }];
  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const [next] = typeof updater === 'function' ? updater(sorting) : updater;
    const key = FIRM_SORT_KEYS.find((candidate) => candidate === next?.id);
    if (next !== undefined && key !== undefined) onSort({ key, descending: next.desc });
  };
  const table = useDataTable({
    data,
    columns,
    getRowId: ({ firm }) => firm.supplierPartyId,
    getCoreRowModel: getCoreRowModel(),
    state: { sorting },
    onSortingChange,
    manualSorting: true,
    enableMultiSort: false,
    enableSortingRemoval: false
  });
  return (
    <DataTable
      table={table}
      aria-label='업체'
      className='text-control [&_thead]:bg-surface [&_thead]:text-label'
      rowProps={() => ({ className: 'group/firm h-12 border-line hover:bg-surface' })}
    />
  );
}
