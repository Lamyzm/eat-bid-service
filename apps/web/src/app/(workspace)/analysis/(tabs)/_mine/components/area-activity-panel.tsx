/**
 * @module 책임: 고른 지역 판의 둘째 덩이(이 지역 내 성적 표 | 지금 열린 공고 목록)를 그린다. 두 칸이 나란히 설지 쌓일지는 판 폭이 정한다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import Link from 'next/link';

import { BidValueCell } from '@/entities/bid-value-cell/components/bid-value-cell';
import { OpenNoticeItem } from '@/entities/open-notice/components/open-notice-item';
import { buildWorkRoute } from '@/routing/work';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Card } from '@/shared/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import type { AreaPaneView } from '../utils/present-area-pane';

const HEADING = 'flex items-baseline justify-between gap-2 text-label font-bold text-ink-1';
const COUNT = 'text-table font-medium text-ink-3';
const NOTE = 'py-2 text-table text-ink-3';

export function AreaActivityPanel({
  pane,
  periodLabel
}: {
  readonly pane: AreaPaneView;
  readonly periodLabel: string;
}) {
  return (
    <Card variant='kit' className='mine-b p-5'>
      <div className='mine-b-inner'>
        <section aria-labelledby='area-record-title' className='min-w-0'>
          <h3 id='area-record-title' className={HEADING}>
            이 지역 내 성적<span className={COUNT}>{periodLabel}</span>
          </h3>
          <RecordTable pane={pane} />
        </section>
        <section aria-labelledby='area-open-title' className='min-w-0'>
          <h3 id='area-open-title' className={HEADING}>
            지금 열린 공고
            {pane.open.kind === 'rows' ? (
              <span className={COUNT}>{formatCount(pane.open.total)}</span>
            ) : null}
          </h3>
          <OpenNotices pane={pane} />
        </section>
      </div>
    </Card>
  );
}

function RecordTable({ pane }: { readonly pane: AreaPaneView }) {
  if (pane.record.kind === 'unread')
    return (
      <p className={NOTE}>{customerStateCopy('cell.read-failed', { subject: '성적' }).title}</p>
    );
  if (pane.record.kind === 'empty') return <p className={NOTE}>이 기간에 넣은 공고가 없어요</p>;
  return (
    // 표의 폭은 판 꼴 CSS(`.mine-record`)가 정한다: 쌓였든 나란히 섰든 칸을 채우고 숫자 열은 칸 폭의 몫이라 이름과 숫자 사이가 크게
    // 벌어지지 않는다(#1055). 좁은 창에서는 머리를 줄여(`넣은`·`미달`) 다섯 칸이 다 든다.
    <div className='mine-record -mx-3 overflow-x-auto'>
      <Table density='kit'>
        <caption className='sr-only'>
          이 지역에 넣은 사업장마다 넣은 공고·낙찰·하한 위·하한미달 수
        </caption>
        <TableHeader>
          <TableRow>
            <TableHead scope='col'>사업장</TableHead>
            <TableHead scope='col' className='w-entered'>
              <span className='mine-num'>
                <span className='long'>넣은 공고</span>
                <span className='short'>넣은</span>
              </span>
            </TableHead>
            <TableHead scope='col' className='w-won'>
              <span className='mine-num'>낙찰</span>
            </TableHead>
            <TableHead scope='col' className='w-above'>
              <span className='mine-num'>하한 위</span>
            </TableHead>
            <TableHead scope='col' className='w-under'>
              <span className='mine-num'>
                <span className='long'>하한미달</span>
                <span className='short'>미달</span>
              </span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pane.record.rows.map((row) => (
            <TableRow key={row.businessId}>
              <TableHead scope='row' title={row.name}>
                {/* 표 칸에는 max-width·말줄임이 먹지 않아 이름은 안쪽 글 상자에서 자른다 — 칸이 늘면 숫자 열이 가로 스크롤 뒤로 숨는다. */}
                <span className='mine-record-name block truncate'>{row.name}</span>
              </TableHead>
              <TableCell className='tabular-nums'>
                <span className='mine-num'>{formatCount(row.entered)}</span>
              </TableCell>
              <TableCell className='tabular-nums'>
                <span className='mine-num'>{formatCount(row.won)}</span>
              </TableCell>
              <TableCell className='tabular-nums'>
                <span className='mine-num'>{formatCount(row.above)}</span>
              </TableCell>
              <TableCell className={cn('tabular-nums', row.under > 0 && 'text-danger')}>
                <span className='mine-num'>{formatCount(row.under)}</span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function OpenNotices({ pane }: { readonly pane: AreaPaneView }) {
  if (pane.open.kind === 'unread')
    return (
      <p className={NOTE}>
        {customerStateCopy('cell.read-failed', { subject: '열린 공고' }).title}
      </p>
    );
  if (pane.open.rows.length === 0) return <p className={NOTE}>지금 열린 공고가 없어요</p>;
  return (
    <>
      <ul className='mt-1'>
        {pane.open.rows.map((row) => (
          <OpenNoticeItem
            key={row.notice.auctionId}
            notice={row.notice}
            value={
              row.value === null ? (
                <span className='text-ink-3'>–</span>
              ) : (
                <BidValueCell cell={row.value} />
              )
            }
          />
        ))}
      </ul>
      {pane.open.total > pane.open.rows.length ? (
        <Link
          href={buildWorkRoute({ areaIds: [pane.id] })}
          className='mt-1 inline-block text-table font-semibold text-brand-strong hover:underline'
        >
          열린 공고 {formatCount(pane.open.total)} 모두 보기 ›
        </Link>
      ) : null}
    </>
  );
}
