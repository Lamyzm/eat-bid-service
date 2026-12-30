/**
 * @module 책임: 페이지로 나눈 표 아래의 페이지 이동 줄(보이는 범위·지금 페이지·처음·이전·다음·끝 링크)을 공식 Pagination 틀(목록 꼴의
 * `nav`) 위에 그린다(#879). 페이지 수와 주소는 부르는 쪽이 정한다 — 페이지를 서버가 나누는 표도 쓴다.
 */
'use client';

import type { Route } from 'next';
import Link from 'next/link';
import type { MouseEvent, ReactNode } from 'react';

import { buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Pagination, PaginationContent, PaginationItem } from '@/shared/ui/pagination';

interface TablePaginationProps {
  /** 1부터 센 지금 페이지다. */
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  /** 셀 것의 단위(곳·명·건). 전체 수 뒤에 붙는다. */
  readonly unit: string;
  /** 그 페이지의 화면 주소다. 페이지는 주소가 소유하므로 칸은 진짜 링크다 — 새 탭 열기·주소 복사가 된다. `shared`는 화면 주소를 모르니 부르는 쪽이 만든다. */
  readonly hrefFor: (page: number) => Route;
  /**
   * 링크를 따라가는 대신 이 화면 안에서 주소 상태만 바꿀 때다(nuqs 얕은 갱신). 수정키 없는 왼쪽 클릭만 가로채고, 새 탭·새 창 열기는
   * 링크에 맡긴다. 없으면 Next `Link`가 옮긴다.
   */
  readonly onPage?: (page: number) => void;
}

/** 새 탭·새 창·내려받기처럼 브라우저가 맡을 클릭이다. 이런 클릭은 가로채지 않는다. */
function opensElsewhere(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

/**
 * 페이지 이동은 주소가 바뀌는 일이라 링크로 그린다(접근성 스킬 §1, #879). 공식 `PaginationLink`는 Next `Link`를 모르므로 같은 꼴을
 * `buttonVariants`로 입힌 `Link`를 쓴다.
 *
 * 끝에 닿은 칸도 `href`를 남기고 `aria-disabled`로 누름만 막는다. `href`를 떼면 `마지막 페이지`를 누른 순간 그 칸이 초점을 받을 수 없게 되어
 * 초점이 body로 떨어진다. 마우스 hover·누름 효과는 pointer-events로 끈다(키보드 초점은 남는다).
 */
function PageLink({
  label,
  target,
  blocked,
  hrefFor,
  onPage,
  className,
  children
}: {
  readonly label: string;
  readonly target: number;
  readonly blocked: boolean;
  readonly hrefFor: (page: number) => Route;
  readonly onPage: ((page: number) => void) | undefined;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <PaginationItem className={className}>
      <Link
        href={hrefFor(target)}
        // 화면 안에서만 주소 상태를 바꾸는 줄은 링크를 따라가지 않으니 미리 읽어 둘 것이 없다.
        prefetch={onPage === undefined ? undefined : false}
        aria-label={label}
        aria-disabled={blocked || undefined}
        className={buttonVariants({
          variant: 'outline',
          size: 'icon',
          className: 'aria-disabled:pointer-events-none'
        })}
        onClick={(event) => {
          if (blocked) {
            event.preventDefault();
            return;
          }
          if (onPage === undefined || opensElsewhere(event)) return;
          event.preventDefault();
          onPage(target);
        }}
      >
        {children}
      </Link>
    </PaginationItem>
  );
}

export function TablePagination({
  page,
  pageSize,
  total,
  unit,
  hrefFor,
  onPage
}: TablePaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  // 주소로 범위 밖 페이지가 들어와도 거꾸로 된 범위를 그리지 않게 보이는 범위와 지금 페이지는 끝 페이지에 맞춘다. 페이지 이동은 부르는 쪽 몫이다.
  const shown = Math.min(Math.max(1, page), pages);
  const first = total === 0 ? 0 : Math.min(total, (shown - 1) * pageSize + 1);
  const last = Math.min(total, shown * pageSize);
  const atStart = shown <= 1;
  const atEnd = shown >= pages;
  const link = { hrefFor, onPage };
  return (
    <Pagination className='mx-0 flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-label text-ink-3'>
      <span className='tabular-nums'>{`전체 ${total}${unit} 가운데 ${first}–${last}`}</span>
      <div className='flex items-center gap-1.5'>
        <span aria-live='polite' className='me-2 font-semibold text-ink-2 tabular-nums'>
          {`총 ${pages}페이지 중 ${shown}페이지`}
        </span>
        <PaginationContent className='gap-1.5'>
          <PageLink
            label='처음 페이지'
            target={1}
            blocked={atStart}
            {...link}
            className='hidden sm:list-item'
          >
            <Icons.chevronsLeft aria-hidden />
          </PageLink>
          <PageLink label='이전 페이지' target={Math.max(1, shown - 1)} blocked={atStart} {...link}>
            <Icons.chevronLeft aria-hidden />
          </PageLink>
          <PageLink
            label='다음 페이지'
            target={Math.min(pages, shown + 1)}
            blocked={atEnd}
            {...link}
          >
            <Icons.chevronRight aria-hidden />
          </PageLink>
          <PageLink
            label='마지막 페이지'
            target={pages}
            blocked={atEnd}
            {...link}
            className='hidden sm:list-item'
          >
            <Icons.chevronsRight aria-hidden />
          </PageLink>
        </PaginationContent>
      </div>
    </Pagination>
  );
}
