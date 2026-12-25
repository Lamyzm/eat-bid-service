/** @module 책임: 값이 나간 공고를 한 줄씩 그리고, 누른 공고 하나만 그 자리 아래로 펼친다. */
'use client';

import type { Temporal } from '@eatbid/domain';
import { Fragment, useId, useState } from 'react';

import type { OperatorValueOrderNotice } from '@/api/operator';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';
import { cn } from '@/shared/lib/cn';
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/shared/ui/table';

import {
  areaListText,
  businessName,
  customerName,
  noticeKey,
  noticeName,
  noticeResult,
  wonText
} from '../utils/present-value-orders';
import {
  ChangeText,
  HeadCell,
  NameCell,
  ResultText,
  ROW_CLASS,
  RowButton,
  SubLine,
  ValueCell,
  WIDE_ONLY
} from './board-cells';
import { NoticeDetail } from './notice-detail';
import { OrderDot } from './order-marks';

function OpenedOrder({
  notice,
  pickedBusinessId
}: {
  readonly notice: OperatorValueOrderNotice;
  readonly pickedBusinessId: string | null;
}) {
  return (
    <ol className='flex list-none flex-wrap items-center gap-1.5 text-label'>
      {notice.assignments.map((entry, index) => (
        <li key={entry.registeredBusinessId} className='inline-flex items-center gap-1.5'>
          {index === 0 ? null : (
            <span aria-hidden className='text-ink-3'>
              ›
            </span>
          )}
          <OrderDot sequence={entry.sequence} />
          <span className={cn(entry.registeredBusinessId === pickedBusinessId && 'font-bold')}>
            {businessName(entry)}
          </span>
        </li>
      ))}
    </ol>
  );
}

interface NoticeTableProps {
  readonly notices: readonly OperatorValueOrderNotice[];
  readonly pickedBusinessId: string | null;
  readonly today: Temporal.PlainDate;
}

export function NoticeTable({ notices, pickedBusinessId, today }: NoticeTableProps) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const tableId = useId();
  return (
    <Table aria-label='값이 나간 공고'>
      <TableHeader>
        <TableRow className='border-line'>
          <HeadCell>공고</HeadCell>
          <HeadCell className={WIDE_ONLY}>지역</HeadCell>
          <HeadCell end className={WIDE_ONLY}>
            기초금액
          </HeadCell>
          <HeadCell>연 순서</HeadCell>
          <HeadCell end>가장 큰 차이</HeadCell>
          <HeadCell>결과</HeadCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        {notices.map((notice) => {
          const key = noticeKey(notice);
          const open = key === openKey;
          const detailId = `${tableId}-${key}`;
          return (
            <Fragment key={key}>
              <TableRow className={ROW_CLASS}>
                <NameCell>
                  <RowButton
                    aria-expanded={open}
                    aria-controls={open ? detailId : undefined}
                    onClick={() => setOpenKey(open ? null : key)}
                  >
                    {noticeName(notice)}
                  </RowButton>
                  <SubLine>
                    {customerName(notice.customer)} ·{' '}
                    <span className='whitespace-nowrap'>
                      {dateText(kstDateOfText(notice.firstAssignedAt), today)}에 처음 나감
                    </span>
                  </SubLine>
                </NameCell>
                <ValueCell className={WIDE_ONLY}>
                  {areaListText(notice.areas[0] ?? null, Math.max(notice.areas.length - 1, 0))}
                </ValueCell>
                <ValueCell end className={WIDE_ONLY}>
                  {wonText(notice.baseAmount.amount)}
                </ValueCell>
                <ValueCell className='whitespace-normal'>
                  <OpenedOrder notice={notice} pickedBusinessId={pickedBusinessId} />
                </ValueCell>
                <ValueCell end>
                  <ChangeText percent={notice.largestChangePercent} />
                </ValueCell>
                <ValueCell className='max-lg:min-w-16 max-lg:whitespace-normal'>
                  <ResultText result={noticeResult(notice)} />
                </ValueCell>
              </TableRow>
              {open ? (
                <TableRow id={detailId} className='border-line bg-surface hover:bg-surface'>
                  <TableCell colSpan={6} className='p-0'>
                    {/* 안쪽 표가 바깥 표의 폭을 넓히지 않게 하고, 좁은 창에서는 그림과 안쪽 표가 함께 옆으로 밀린다. */}
                    <div className='w-0 min-w-full overflow-x-auto'>
                      <NoticeDetail notice={notice} today={today} />
                    </div>
                  </TableCell>
                </TableRow>
              ) : null}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}
