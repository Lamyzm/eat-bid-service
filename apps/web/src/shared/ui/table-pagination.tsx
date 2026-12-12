/**
 * @module 책임: 페이지로 나눈 표 아래의 페이지 이동 줄(보이는 범위·지금 페이지·처음·이전·다음·끝 단추)을 공식 Pagination 틀(목록 꼴의
 * `nav`) 위에 그린다(#879). 페이지 수와 이동은 부르는 쪽이 정한다 — 페이지를 서버가 나누는 표도 쓴다.
 */
'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Pagination, PaginationContent, PaginationItem } from '@/shared/ui/pagination';

interface TablePaginationProps {
  /** 1부터 센 지금 페이지다. */
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  /** 셀 것의 단위(곳·건). 전체 수 뒤에 붙는다. */
  readonly unit: string;
  readonly onPage: (page: number) => void;
}

/**
 * 공식 `PaginationLink`는 주소 링크(`<a href>`)다. 이 줄을 쓰는 화면은 페이지를 주소 상태(nuqs·router)로 바꾸는 단추를 누르므로 링크
 * 대신 단추를 목록 칸에 둔다 — `href` 없는 `<a>`는 키보드로 닿지 않는다.
 *
 * 끝에 닿은 단추는 `disabled`가 아니라 `aria-disabled`로 둔다. `마지막 페이지`를 누른 순간 그 단추가 `disabled`가 되면 초점이 body로
 * 떨어져 키보드 사용자가 자리를 잃는다. 누름은 여기서 무시하고, 마우스 hover·누름 효과는 pointer-events로 끈다(키보드 초점은 남는다).
 */
function PageButton({
  label,
  target,
  blocked,
  onPage,
  className,
  children
}: {
  readonly label: string;
  readonly target: number;
  readonly blocked: boolean;
  readonly onPage: (page: number) => void;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <PaginationItem className={className}>
      <Button
        variant='outline'
        size='icon'
        aria-label={label}
        aria-disabled={blocked || undefined}
        className='aria-disabled:pointer-events-none'
        onClick={() => {
          if (!blocked) onPage(target);
        }}
      >
        {children}
      </Button>
    </PaginationItem>
  );
}

export function TablePagination({ page, pageSize, total, unit, onPage }: TablePaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  // 주소로 범위 밖 페이지가 들어와도 거꾸로 된 범위를 그리지 않게 보이는 범위만 자른다. 페이지 이동은 부르는 쪽 몫이다.
  const shown = Math.min(Math.max(1, page), pages);
  const first = total === 0 ? 0 : Math.min(total, (shown - 1) * pageSize + 1);
  const last = Math.min(total, shown * pageSize);
  const atStart = page <= 1;
  const atEnd = page >= pages;
  return (
    <Pagination className='mx-0 flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-label text-ink-3'>
      <span className='tabular-nums'>
        {`전체 ${total}${unit} 가운데 ${first}–${last}`}
      </span>
      <span className='flex items-center gap-1.5'>
        <span aria-live='polite' className='me-2 font-semibold text-ink-2 tabular-nums'>
          {page}페이지 / 전체 {pages}페이지
        </span>
        <PaginationContent className='gap-1.5'>
          <PageButton
            label='처음 페이지'
            target={1}
            blocked={atStart}
            onPage={onPage}
            className='hidden sm:list-item'
          >
            <Icons.chevronsLeft aria-hidden />
          </PageButton>
          <PageButton label='이전 페이지' target={page - 1} blocked={atStart} onPage={onPage}>
            <Icons.chevronLeft aria-hidden />
          </PageButton>
          <PageButton label='다음 페이지' target={page + 1} blocked={atEnd} onPage={onPage}>
            <Icons.chevronRight aria-hidden />
          </PageButton>
          <PageButton
            label='마지막 페이지'
            target={pages}
            blocked={atEnd}
            onPage={onPage}
            className='hidden sm:list-item'
          >
            <Icons.chevronsRight aria-hidden />
          </PageButton>
        </PaginationContent>
      </span>
    </Pagination>
  );
}
