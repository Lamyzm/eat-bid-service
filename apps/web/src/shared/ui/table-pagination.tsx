/**
 * @module 책임: 쪽으로 나눈 표 아래의 쪽 나누기 줄(보이는 범위·지금 쪽·처음·이전·다음·끝 단추)을 그린다. 꼴은 shadcn-admin(MIT,
 * satnaing/shadcn-admin)의 data-table pagination에서 옮겼고, 쪽 수와 이동은 부르는 쪽이 정한다 — 쪽을 서버가 나누는 표도 쓴다.
 */
'use client';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

interface TablePaginationProps {
  /** 1부터 센 지금 쪽이다. */
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly onPage: (page: number) => void;
}

export function TablePagination({ page, pageSize, total, onPage }: TablePaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  const atStart = page <= 1;
  const atEnd = page >= pages;
  return (
    <nav
      aria-label='쪽'
      className='flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-label text-ink-3'
    >
      <span className='tabular-nums'>
        {first}–{last} / {total}
      </span>
      <span className='flex items-center gap-1.5'>
        <span className='me-2 font-semibold text-ink-2 tabular-nums'>
          {page} / {pages}쪽
        </span>
        <Button
          variant='outline'
          size='icon'
          aria-label='첫 쪽'
          disabled={atStart}
          className='hidden sm:inline-flex'
          onClick={() => onPage(1)}
        >
          <Icons.chevronsLeft aria-hidden />
        </Button>
        <Button
          variant='outline'
          size='icon'
          aria-label='이전 쪽'
          disabled={atStart}
          onClick={() => onPage(page - 1)}
        >
          <Icons.chevronLeft aria-hidden />
        </Button>
        <Button
          variant='outline'
          size='icon'
          aria-label='다음 쪽'
          disabled={atEnd}
          onClick={() => onPage(page + 1)}
        >
          <Icons.chevronRight aria-hidden />
        </Button>
        <Button
          variant='outline'
          size='icon'
          aria-label='마지막 쪽'
          disabled={atEnd}
          className='hidden sm:inline-flex'
          onClick={() => onPage(pages)}
        >
          <Icons.chevronsRight aria-hidden />
        </Button>
      </span>
    </nav>
  );
}
