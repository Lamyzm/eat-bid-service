/**
 * @module 책임: 계정을 켜기 전 고객의 사업장을 표로 그린다 — 상호와 살펴볼 것, 넣을 지역, 이번 달 넣은 공고, 함께 넣은 고객. 줄을 누르면 그 사업장의
 * 자세한 것이 바로 아래에 펼쳐진다(admin-area §5).
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { Fragment, useState } from 'react';

import type { OperatorCustomerBusiness } from '@/api/operator';
import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { useBusinessAreas } from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/hooks/use-business-areas';
import { useSharedCustomers } from '@/app/(admin)/admin/customers/[workspaceId]/_shared-customers/hooks/use-shared-customers';
import { sharedBusinessOf } from '@/app/(admin)/admin/customers/[workspaceId]/_shared-customers/utils/shared-business';
import { businessFlagsOf } from '@/app/(admin)/admin/customers/_utils/present-business';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { useAreaTarget } from '../hooks/use-area-target';
import { useRemovedNotice } from '../hooks/use-removed-notice';
import { areaCellOf, openRowOf, sharedCellOf, type RowCell } from '../utils/present-rows';
import { BusinessDetail, DetailRow } from './business-detail';
import { RemovedNotice } from './removed-notice';

const HEADING_ID = 'business-title';
/** 좁은 폭에서는 상호와 넣을 지역만 남긴다. 나머지 둘은 펼친 줄에 있다. */
const WIDE_ONLY = 'hidden @min-[34rem]/businesses:table-cell';
const NARROW_ONLY = '@min-[34rem]/businesses:hidden';
const HEAD = 'h-10 px-3 text-label font-semibold text-ink-3';
const CELL = 'px-3 py-2.5';

interface BusinessTableProps {
  readonly workspaceId: string;
  readonly businesses: readonly OperatorCustomerBusiness[];
  /** 서버가 읽은 시각이다. 날짜 글의 오늘을 여기서 정한다. */
  readonly asOf: string;
}

export function BusinessTable({ workspaceId, businesses, asOf }: BusinessTableProps) {
  const today = kstDateOf(Temporal.Instant.from(asOf));
  const areas = useBusinessAreas(workspaceId);
  const shared = useSharedCustomers(workspaceId);
  const target = useAreaTarget(businesses, areas.kind === 'ready' ? areas.areas : null);
  const [picked, setPicked] = useState<string | null>();
  const open = openRowOf(businesses, picked, target);
  const { removedNumber, noticeRef, announceRemoved } = useRemovedNotice();
  return (
    <section
      aria-labelledby={HEADING_ID}
      className='@container/businesses min-w-0 self-start overflow-hidden rounded-panel bg-panel'
    >
      <h2 id={HEADING_ID} className='sr-only'>
        사업장
      </h2>
      {/* 표 아래에 두면 다음 사업장이 펼쳐질 때 화면 밖으로 밀려난다. */}
      <RemovedNotice ref={noticeRef} number={removedNumber} className='px-5 pt-4' />
      {businesses.length === 0 ? (
        <p className='px-5 py-6 text-body text-ink-3'>등록한 사업장이 없어요</p>
      ) : (
        <Table className='table-fixed' aria-labelledby={HEADING_ID}>
          <TableHeader>
            <TableRow className='border-line hover:bg-transparent'>
              <TableHead
                scope='col'
                className={cn(HEAD, 'w-1/2 pl-5 tabular-nums @min-[34rem]/businesses:w-27/100')}
              >
                사업장 {businesses.length}곳
              </TableHead>
              <TableHead scope='col' className={cn(HEAD, 'w-1/2 @min-[34rem]/businesses:w-28/100')}>
                넣을 지역
              </TableHead>
              <TableHead scope='col' className={cn(HEAD, WIDE_ONLY, 'w-1/5')}>
                이번 달 넣은 공고
              </TableHead>
              <TableHead scope='col' className={cn(HEAD, WIDE_ONLY, 'w-1/4')}>
                함께 넣은 고객
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {businesses.map((business) => {
              const id = business.registeredBusinessId;
              return (
                <Fragment key={id}>
                  <BusinessRow
                    business={business}
                    area={areaCellOf(areas, id)}
                    shared={sharedCellOf(sharedBusinessOf(shared, id))}
                    open={open === id}
                    onToggle={() => setPicked(open === id ? null : id)}
                  />
                  {open === id ? (
                    <TableRow className='border-line hover:bg-transparent'>
                      <TableCell colSpan={4} className='p-0 whitespace-normal'>
                        <div id={panelIdOf(id)} className='px-5 pt-2 pb-5'>
                          <BusinessDetail
                            workspaceId={workspaceId}
                            business={business}
                            onRemoved={announceRemoved}
                            today={today}
                          >
                            <DetailRow label='이번 달 넣은 공고' className={NARROW_ONLY}>
                              {business.monthBidCount}건
                            </DetailRow>
                          </BusinessDetail>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

function panelIdOf(registeredBusinessId: string): string {
  return `business-${registeredBusinessId}-detail`;
}

function BusinessRow({
  business,
  area,
  shared,
  open,
  onToggle
}: {
  readonly business: OperatorCustomerBusiness;
  readonly area: RowCell;
  readonly shared: RowCell;
  readonly open: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <TableRow
      className={cn(
        'relative h-18 border-line hover:bg-surface has-aria-expanded:bg-transparent has-aria-expanded:hover:bg-surface',
        // 펼친 줄은 아래 자세한 것과 한 덩어리로 보이게 사이 선을 지운다.
        open && 'border-b-0'
      )}
    >
      <TableHead scope='row' className={cn(CELL, 'h-auto pl-5 font-normal')}>
        {/* 단추의 덮개가 줄 전체를 덮어 어디를 눌러도 펼쳐진다. 누를 때 줄어드는 단추는 덮개까지 단추 크기로 줄여 다른 칸의 누름을 놓친다. */}
        <Button
          variant='ghost'
          interaction='quiet'
          aria-expanded={open}
          aria-controls={open ? panelIdOf(business.registeredBusinessId) : undefined}
          onClick={onToggle}
          className='static grid h-auto w-full justify-normal justify-items-start gap-0 rounded-focus p-0 text-left after:absolute after:inset-0 hover:bg-transparent focus-visible:after:rounded-row focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand aria-expanded:bg-transparent'
        >
          <span className='flex w-full min-w-0 items-center gap-1'>
            <b className='truncate text-control font-bold text-ink-1'>
              {business.label ?? '상호 모름'}
            </b>
            <Icons.chevronDown
              aria-hidden
              className={cn(
                'size-4 shrink-0 text-ink-3 transition-transform',
                open && 'rotate-180'
              )}
            />
          </span>
          <span className='text-table font-medium text-ink-3 tabular-nums'>
            {businessNumberText(business.businessNumber)}
          </span>
          {businessFlagsOf(business).map((flag) => (
            <span
              key={flag.kind}
              className={cn(
                'text-table font-semibold',
                flag.kind === 'caution' ? 'text-caution' : 'text-ink-1'
              )}
            >
              {flag.text}
            </span>
          ))}
        </Button>
      </TableHead>
      <TableCell className={CELL}>
        <CellText cell={area} />
      </TableCell>
      <TableCell className={cn(CELL, WIDE_ONLY)}>
        <b className='text-control font-bold tabular-nums'>{business.monthBidCount}건</b>
      </TableCell>
      <TableCell className={cn(CELL, WIDE_ONLY)}>
        <CellText cell={shared} />
      </TableCell>
    </TableRow>
  );
}

function CellText({ cell }: { readonly cell: RowCell }) {
  switch (cell.kind) {
    case 'reading':
      return <Skeleton className='h-9 w-24' />;
    case 'failed':
      return <span className='text-table text-ink-3'>불러오지 못했어요</span>;
    case 'empty':
      return (
        <span className='text-ink-3'>
          <span aria-hidden>–</span>
          <span className='sr-only'>{cell.reason}</span>
        </span>
      );
    case 'ready':
      return (
        <span className='grid min-w-0 tabular-nums'>
          <b
            className={cn(
              'truncate text-control font-bold',
              cell.caution ? 'text-caution' : 'text-ink-1'
            )}
          >
            {cell.text}
          </b>
          {cell.note === null ? null : (
            <span className='truncate text-table text-ink-3'>{cell.note}</span>
          )}
        </span>
      );
  }
}
