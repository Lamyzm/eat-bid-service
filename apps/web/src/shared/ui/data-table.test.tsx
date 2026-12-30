import { afterEach, describe, expect, test } from 'bun:test';
import {
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  type ColumnDef,
  type SortingState
} from '@tanstack/react-table';
import { cleanup, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { DataTable, useDataTable } from './data-table';

interface School {
  readonly name: string;
  readonly bids: number;
  readonly region: string;
}

const rows: School[] = [
  { name: '나래초', bids: 3, region: '양산' },
  { name: '가람중', bids: 12, region: '김해' },
  { name: '다솜고', bids: 7, region: '양산' }
];

const columns: ColumnDef<School>[] = [
  { accessorKey: 'name', header: '학교' },
  { accessorKey: 'bids', header: '넣은 공고', meta: { headClassName: 'text-right' } },
  { accessorKey: 'region', header: '지역', enableSorting: false }
];

function ClientTable({ filter = '' }: { readonly filter?: string }) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useDataTable({
    data: rows,
    columns,
    state: { sorting, globalFilter: filter },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel()
  });
  return <DataTable table={table} aria-label='학교' />;
}

function ServerTable({ onSorting }: { readonly onSorting: (next: SortingState) => void }) {
  const table = useDataTable({
    data: rows,
    columns,
    state: { sorting: [{ id: 'bids', desc: false }] },
    onSortingChange: (updater) =>
      onSorting(typeof updater === 'function' ? updater([{ id: 'bids', desc: false }]) : updater),
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true
  });
  return <DataTable table={table} aria-label='학교' />;
}

function firstColumn(table: HTMLElement): string[] {
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0]?.textContent ?? '');
}

afterEach(cleanup);

describe('공용 표 틀(TanStack Table)', () => {
  test('머리글은 scope가 있는 열 머리글이고 정렬할 수 있는 열만 단추를 가진다', () => {
    const screen = render(<ClientTable />);
    const headers = screen.getAllByRole('columnheader');
    expect(headers.map((header) => header.getAttribute('scope'))).toEqual(['col', 'col', 'col']);
    expect(screen.getByRole('button', { name: '학교' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '넣은 공고' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '지역' })).toBeNull();
    expect(headers[1]?.className).toContain('text-right');
  });

  test('머리글을 누르면 그 열로 줄을 늘어놓고 aria-sort는 정렬한 칸에만 붙는다', async () => {
    const screen = render(<ClientTable />);
    const table = screen.getByRole('table', { name: '학교' });
    expect(screen.getAllByRole('columnheader').some((h) => h.hasAttribute('aria-sort'))).toBe(
      false
    );

    await userEvent.click(screen.getByRole('button', { name: '학교' }));
    expect(firstColumn(table)).toEqual(['가람중', '나래초', '다솜고']);
    const [school, bids] = screen.getAllByRole('columnheader');
    expect(school?.getAttribute('aria-sort')).toBe('ascending');
    expect(bids?.hasAttribute('aria-sort')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: '학교' }));
    expect(firstColumn(table)).toEqual(['다솜고', '나래초', '가람중']);
    expect(school?.getAttribute('aria-sort')).toBe('descending');
  });

  test('키보드로 머리글 단추에 가서 Enter를 누르면 정렬된다', async () => {
    const screen = render(<ClientTable />);
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '학교' }));
    await userEvent.keyboard('{Enter}');
    expect(screen.getAllByRole('columnheader')[0]?.getAttribute('aria-sort')).toBe('ascending');
  });

  test('거르기 값이 있으면 걸린 줄만 그린다', () => {
    const screen = render(<ClientTable filter='양산' />);
    expect(firstColumn(screen.getByRole('table', { name: '학교' }))).toEqual(['나래초', '다솜고']);
  });

  test('서버가 정렬하는 표는 머리글을 눌러도 줄을 직접 늘어놓지 않고 바뀔 정렬만 알린다', async () => {
    const asked: SortingState[] = [];
    const screen = render(<ServerTable onSorting={(next) => asked.push(next)} />);
    const table = screen.getByRole('table', { name: '학교' });
    expect(screen.getAllByRole('columnheader')[1]?.getAttribute('aria-sort')).toBe('ascending');

    await userEvent.click(screen.getByRole('button', { name: '학교' }));
    expect(asked).toEqual([[{ id: 'name', desc: false }]]);
    expect(firstColumn(table)).toEqual(['나래초', '가람중', '다솜고']);
  });
});

describe('부품판 표 밀도(#913)', () => {
  function KitTable() {
    const table = useDataTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });
    return <DataTable table={table} density='kit' aria-label='학교' />;
  }

  test('DataTable에 density="kit"을 주면 머리 36·줄 40 칸으로 그린다', () => {
    const screen = render(<KitTable />);
    const table = screen.getByRole('table', { name: '학교' });
    expect(table.getAttribute('data-density')).toBe('kit');
    expect(screen.getAllByRole('columnheader')[0]?.className).toContain('h-row-head');
    expect(screen.getAllByRole('cell')[0]?.className).toContain('h-row');
  });
});

describe('줄 아래 펼침', () => {
  function OpenedTable() {
    const table = useDataTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });
    return (
      <DataTable
        table={table}
        renderBelow={(row) => (row.index === 1 ? <p>펼친 내용</p> : null)}
        aria-label='학교'
      />
    );
  }

  test('펼친 줄 바로 아래에만 표 전체 폭의 줄을 하나 더 그린다', () => {
    const screen = render(<OpenedTable />);
    const below = screen.getByText('펼친 내용').closest('tr');
    expect(below?.previousElementSibling).toBe(screen.getAllByRole('row')[2] ?? null);
    expect(below?.querySelector('td')?.colSpan).toBe(columns.length);
    expect(screen.getAllByRole('row')).toHaveLength(1 + rows.length + 1);
  });
});
