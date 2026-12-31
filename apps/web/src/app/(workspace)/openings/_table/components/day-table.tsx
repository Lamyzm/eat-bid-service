/**
 * @module 책임: 하루의 공고를 표로 보인다. 그림과 같은 공고와 차례이고 맨 아래에 그림에 없는 공고를 묶는다. 줄 어디를 눌러도 그 공고를 연다.
 */
'use client';

import { memo, useImperativeHandle, useMemo, type Ref, type SyntheticEvent } from 'react';

import type { NoticeLinks } from '@/app/(workspace)/openings/_hooks/use-notice-links';
import type { CurtainPlace } from '@/app/(workspace)/openings/_utils/curtain';
import type { DayView } from '@/app/(workspace)/openings/_utils/day-view';
import { cn } from '@/shared/lib/cn';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { useTablePlace } from '../hooks/use-table-place';
import { useTableReach } from '../hooks/use-table-reach';
import { focusRow, revealRow, rowCurtain } from '../utils/row-place';
import {
  firstLines,
  lineCount,
  lineOf,
  tableSections,
  type TableSection
} from '../utils/table-sections';
import { NoticeRow } from './notice-row';
import { TableEnd } from './table-end';

/** 휴대폰에서도 남는 열의 수다. 묶음 머리가 숨긴 열까지 이어지면 그 열의 자리가 빈칸으로 남는다. */
const PHONE_COLUMNS = 3;
const HIDDEN_ON_PHONE = 2;

export const DayTable = memo(function DayTable({
  ref,
  view,
  links,
  toHidden,
  dim,
  openId,
  onArrive,
  onPick
}: {
  readonly ref?: Ref<CurtainPlace>;
  readonly view: DayView;
  readonly links: NoticeLinks;
  /** 그림에 없는 공고로 건너뛰는 중이다. 그 묶음으로 옮기고 나면 `onArrive`로 알린다. */
  readonly toHidden: boolean;
  readonly dim: boolean;
  /** 다시 보는 공고다. 다시 보기가 위에 있으므로 자리와 스크롤은 그대로 두고 보이지만 않게 한다. */
  readonly openId: string | null;
  readonly onArrive: () => void;
  /** 가리키거나 초점이 간 공고다. */
  readonly onPick: (auctionId: string) => void;
}) {
  const box = useTablePlace(toHidden, onArrive);
  const sections = useMemo(() => tableSections(view), [view]);
  const { limit, grow } = useTableReach(toHidden, lineOf(sections, openId));
  const drawn = firstLines(sections, limit);

  useImperativeHandle(ref, () => {
    const within = (act: (table: HTMLElement, auctionId: string) => void) => (id: string) => {
      if (box.current !== null) act(box.current, id);
    };
    return {
      curtain: (id) => (box.current === null ? null : rowCurtain(box.current, id)),
      reveal: within(revealRow),
      focus: within(focusRow)
    };
  }, [box]);

  const follow = ({ target }: SyntheticEvent) => {
    const id =
      target instanceof Element ? target.closest<HTMLElement>('[data-auction]')?.dataset : null;
    if (id?.auction !== undefined) onPick(id.auction);
  };

  return (
    // 표가 스스로 만드는 가로 스크롤 상자를 풀어야 머리 줄이 이 상자(휴대폰은 화면)의 스크롤에 붙는다.
    <div
      ref={box}
      data-slot='day-table'
      className={cn(
        'transition-opacity [&>[data-slot=table-container]]:overflow-visible',
        dim && 'opacity-60',
        openId !== null && 'opacity-0'
      )}
      onPointerOver={follow}
      onFocus={follow}
    >
      <Table density='kit' className='table-fixed text-control'>
        <TableHeader className='sticky top-0 z-1 bg-panel shadow-[inset_0_-1px_var(--eb-line)] max-md:top-(--workspace-header-height)'>
          <TableRow>
            <TableHead scope='col' className='text-label font-semibold text-ink-2'>
              학교와 품목
            </TableHead>
            <TableHead
              scope='col'
              className='w-26.5 text-label font-semibold text-ink-2 max-md:hidden'
            >
              참여 업체 수
            </TableHead>
            <TableHead
              scope='col'
              className='w-31.5 text-label font-semibold text-ink-2 max-md:hidden'
            >
              하한
            </TableHead>
            <TableHead
              scope='col'
              className='w-75 pl-7.5 text-left text-label font-semibold text-ink-2 md:@max-5xl/table:w-44 max-md:w-22.5 max-md:pl-1.5'
            >
              낙찰
            </TableHead>
            <TableHead
              scope='col'
              className='w-75 pl-7.5 text-left text-label font-semibold text-ink-2 md:@max-5xl/table:w-44 max-md:w-22.5 max-md:pl-1.5'
            >
              내 값
            </TableHead>
          </TableRow>
        </TableHeader>
        {drawn.map((section, index) => (
          <Section
            key={section.key}
            section={section}
            links={links}
            firstHidden={section.hidden && drawn[index - 1]?.hidden !== true}
          />
        ))}
      </Table>
      {/* 줄을 붙일 때마다 새로 세워, 끝이 아직 가까우면 이어서 붙인다. */}
      {limit < lineCount(sections) ? <TableEnd key={limit} onNear={grow} /> : null}
    </div>
  );
});

function Section({
  section: { title, lines },
  links,
  firstHidden
}: {
  readonly section: TableSection;
  readonly links: NoticeLinks;
  /** 그림에 없는 공고가 시작하는 묶음이다. */
  readonly firstHidden: boolean;
}) {
  return (
    <TableBody>
      {title === null ? null : (
        <TableRow variant='group'>
          <TableHead
            scope='rowgroup'
            colSpan={PHONE_COLUMNS}
            data-hidden-title={firstHidden || undefined}
            tabIndex={firstHidden ? -1 : undefined}
            className='scroll-mt-32 pt-3 text-control tabular-nums outline-none'
          >
            {title}
          </TableHead>
          <TableCell aria-hidden colSpan={HIDDEN_ON_PHONE} className='max-md:hidden' />
        </TableRow>
      )}
      {lines.map((line) => (
        <NoticeRow key={line.notice.auctionId} line={line} links={links} />
      ))}
    </TableBody>
  );
}
