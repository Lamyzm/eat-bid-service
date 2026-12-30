/**
 * @module 책임: TanStack Table이 정한 열·정렬·행 모델을 우리 표 부품(`@/shared/ui/table`)으로 그린다 — 정렬할 수 있는 머리글은
 * 단추로, 지금 정렬은 그 칸의 `aria-sort`로 낸다(ADR 0031 결정 4). 정렬·거르기를 브라우저가 할지 서버가 할지는 표를 만드는 쪽이 고른다.
 */
'use client';

import {
  flexRender,
  type Header,
  type Row,
  type RowData,
  type Table as TanstackTable,
  type TableOptions,
  useReactTable
} from '@tanstack/react-table';
import { Fragment, type ComponentProps, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableDensity
} from '@/shared/ui/table';

declare module '@tanstack/react-table' {
  // TanStack이 열 정의의 `meta` 꼴을 이 이름으로 넓히게 한다. 두 형식 인자는 TanStack 선언과 같아야 합쳐진다.
  interface ColumnMeta<TData extends RowData, TValue> {
    /** 머리글 칸(`th`)의 꼴이다. 숫자 열의 오른쪽 맞춤처럼 몸 칸과 맞춰야 하는 것은 두 칸에 같이 준다. */
    readonly headClassName?: string;
    /** 몸 칸(`td`)의 꼴이다. */
    readonly cellClassName?: string;
  }
}

/**
 * TanStack 표 인스턴스를 만든다. 앱의 표는 이 hook 하나로만 `useReactTable`을 부른다.
 *
 * TanStack은 같은 인스턴스를 고쳐 쓰고 함수를 돌려주므로 React Compiler가 기억하면 화면이 낡는다. React Compiler는 annotation
 * mode라 `"use memo"`를 단 컴포넌트만 손대므로, 이 hook을 부르는 컴포넌트에는 `"use memo"`를 달지 않는다.
 */
export function useDataTable<TData>(options: TableOptions<TData>): TanstackTable<TData> {
  // oxlint-disable-next-line react/incompatible-library -- 위 설명대로 컴파일러 기억 밖에서만 쓴다(annotation mode, ADR 0031 결정 4)
  return useReactTable(options);
}

/** `aria-sort`는 지금 정렬한 칸에만 둔다 — 모든 칸에 `none`을 달면 낭독기가 머리글마다 같은 말을 되풀이한다(WAI-ARIA APG 정렬 표). */
function ariaSortOf<TData>(header: Header<TData, unknown>): 'ascending' | 'descending' | undefined {
  const sorted = header.column.getIsSorted();
  if (sorted === 'asc') return 'ascending';
  if (sorted === 'desc') return 'descending';
  return undefined;
}

function SortIcon({ sorted }: { readonly sorted: false | 'asc' | 'desc' }) {
  if (sorted === 'asc') return <Icons.chevronUp aria-hidden className='size-4 text-brand' />;
  if (sorted === 'desc') return <Icons.chevronDown aria-hidden className='size-4 text-brand' />;
  return <Icons.chevronsUpDown aria-hidden className='size-4 text-ink-3 opacity-60' />;
}

function DataTableHead<TData>({ header }: { readonly header: Header<TData, unknown> }) {
  const { column } = header;
  const content = header.isPlaceholder
    ? null
    : flexRender(column.columnDef.header, header.getContext());
  return (
    <TableHead
      scope='col'
      // 묶은 머리글(예: "낙찰" 아래 금액·비율)은 아래 칸 수만큼 넓어진다. 1이면 속성을 두지 않는다.
      colSpan={header.colSpan > 1 ? header.colSpan : undefined}
      aria-sort={ariaSortOf(header)}
      className={column.columnDef.meta?.headClassName}
    >
      {column.getCanSort() ? (
        // 머리글 글이 곧 단추 이름이다. 정렬 상태는 단추가 아니라 칸의 aria-sort가 말한다.
        <button
          type='button'
          onClick={column.getToggleSortingHandler()}
          className={cn(
            '-mx-1 inline-flex h-8 items-center gap-1 rounded-chip px-1 hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
            column.getIsSorted() !== false && 'font-bold text-ink-1'
          )}
        >
          {content}
          <SortIcon sorted={column.getIsSorted()} />
        </button>
      ) : (
        content
      )}
    </TableHead>
  );
}

type RowProps = Omit<ComponentProps<'tr'>, 'children'>;

interface DataTableProps<TData> extends Omit<ComponentProps<'table'>, 'children'> {
  readonly table: TanstackTable<TData>;
  /** 줄마다 덧붙일 속성(고른 줄의 `data-state`, 줄 색)이다. */
  readonly rowProps?: (row: Row<TData>) => RowProps;
  /** 줄 바로 아래에 표 전체 폭으로 펼칠 내용이다. null이면 펼치지 않는다. 펼치고 접는 단추는 줄 안의 칸이 갖는다. */
  readonly renderBelow?: (row: Row<TData>) => ReactNode;
  /** 표 밀도다. 새 화면은 부품판 `kit`(줄 40·머리 36)을 주고, 옛 화면은 주지 않아 옛 꼴을 지킨다. */
  readonly density?: TableDensity;
}

export function DataTable<TData>({
  table,
  rowProps,
  renderBelow,
  ...tableProps
}: DataTableProps<TData>) {
  return (
    <Table {...tableProps}>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className='hover:bg-transparent'>
            {group.headers.map((header) => (
              <DataTableHead key={header.id} header={header} />
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => {
          const below = renderBelow?.(row) ?? null;
          return (
            <Fragment key={row.id}>
              <TableRow {...rowProps?.(row)}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} className={cell.column.columnDef.meta?.cellClassName}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
              {below === null ? null : (
                <TableRow data-below='' className='hover:bg-transparent'>
                  <TableCell colSpan={row.getVisibleCells().length} className='whitespace-normal'>
                    {below}
                  </TableCell>
                </TableRow>
              )}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}
