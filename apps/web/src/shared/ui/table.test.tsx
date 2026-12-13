import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import {
  Table,
  TableBody,
  TableCell,
  TableCellSub,
  TableHead,
  TableHeader,
  TableRow
} from './table';

afterEach(cleanup);

function SampleTable({ density }: { readonly density?: 'default' | 'kit' }) {
  return (
    <Table density={density} aria-label='지난 낙찰'>
      <TableHeader>
        <TableRow>
          <TableHead scope='col'>학교</TableHead>
          <TableHead scope='col'>낙찰 값</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow variant='group'>
          <TableHead scope='rowgroup' colSpan={2}>
            하한선 위
          </TableHead>
        </TableRow>
        <TableRow>
          <TableHead scope='row'>
            나래초
            <TableCellSub>돼지고기 외 2</TableCellSub>
          </TableHead>
          <TableCell>90.111%</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

describe('공용 표의 부품판 밀도(kit)', () => {
  test('머리는 36·글 400 회색, 몸 칸은 40·줄 사이 1px이고 첫 칸만 왼쪽 안쪽 12다', () => {
    const screen = render(<SampleTable density='kit' />);
    const [schoolHead, valueHead] = screen.getAllByRole('columnheader');
    expect(schoolHead?.className).toContain('h-row-head');
    expect(schoolHead?.className).toContain('text-ink-3');
    expect(valueHead?.className).toContain('text-right');

    const cell = screen.getByRole('cell', { name: '90.111%' });
    expect(cell.className).toContain('h-row');
    expect(cell.className).toContain('border-line');
    expect(cell.className).toContain('first:pl-cell-first');
  });

  test('hover 면은 칸이 칠하고 양 끝 칸만 반경 8로 둥글린다(줄은 칠하지 않는다)', () => {
    const screen = render(<SampleTable density='kit' />);
    const cell = screen.getByRole('cell', { name: '90.111%' });
    expect(cell.className).toContain('group-hover/row:bg-press');
    expect(cell.className).toContain('group-hover/row:last:rounded-r-row');
    expect(cell.closest('tr')?.className).not.toContain('hover:bg-muted');
  });

  test('묶음 머리 줄은 44 높이의 rowgroup 머리이고 hover 면이 없다', () => {
    const screen = render(<SampleTable density='kit' />);
    const group = screen.getByRole('rowheader', { name: '하한선 위' });
    expect(group.getAttribute('scope')).toBe('rowgroup');
    expect(group.className).toContain('h-row-group');
    expect(group.className).not.toContain('group-hover/row:bg-press');
  });

  test('몸의 이름 칸은 굵기 600이고 둘째 줄은 같은 칸 안 회색 13이다', () => {
    const screen = render(<SampleTable density='kit' />);
    const name = screen.getByRole('rowheader', { name: /나래초/ });
    expect(name.className).toContain('font-semibold');
    const sub = name.querySelector('[data-slot=table-cell-sub]');
    expect(sub?.className).toContain('text-ink-3');
  });

  test('밀도를 주지 않은 옛 표는 옛 꼴 그대로다', () => {
    const screen = render(<SampleTable />);
    const cell = screen.getByRole('cell', { name: '90.111%' });
    expect(cell.className).toContain('p-2');
    expect(cell.className).not.toContain('h-row');
    expect(cell.closest('tr')?.className).toContain('border-b');
  });
});
