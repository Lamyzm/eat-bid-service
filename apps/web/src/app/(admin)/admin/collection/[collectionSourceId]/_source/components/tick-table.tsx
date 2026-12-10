/**
 * @module 책임: 수집 모드 하나의 회차 이력을 시작이 늦은 것부터 절대 시각(서울)·결과·건수·걸린 시간·workflow 이름과 함께 그린다(#576).
 * 날짜가 바뀌는 줄 앞에 날짜 묶음 머리를 둔다.
 */
import type { CollectionTick } from '@/api/operator';
import { groupDigits } from '@/shared/lib/number-format';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { ToneTag } from '@/shared/ui/tone-tag';

import {
  agoText,
  durationText,
  momentText,
  seoulDay,
  tickResultText
} from '@/app/(admin)/admin/collection/_utils/present-collection';

const HEAD = 'px-2.5 text-label font-medium text-ink-3';
const CELL = 'px-2.5 py-2 align-top tabular-nums';
const NUMBER = `${CELL} text-right text-body text-ink-1`;
const COLUMNS = 8;

function counts(tick: CollectionTick): readonly [string, string, string] {
  if (tick.outcome !== 'published') return ['–', '–', '–'];
  return [
    groupDigits(tick.publishedCount),
    groupDigits(tick.excludedCount),
    groupDigits(tick.expectedCount)
  ];
}

export function TickTable({
  ticks,
  observedAt
}: {
  readonly ticks: readonly CollectionTick[];
  readonly observedAt: string;
}) {
  // 서울 날짜마다 tbody 하나다. `scope='rowgroup'` 머리는 자기 tbody의 줄만 묶으므로 날짜를 나눠야 읽기 도구가 맞는 날짜를 읽는다.
  const days: { key: string; text: string; rows: React.ReactNode[] }[] = [];
  for (const [index, tick] of ticks.entries()) {
    const day = seoulDay(tick.startedAt);
    let current = days.at(-1);
    if (current?.key !== day.key) {
      current = { ...day, rows: [] };
      days.push(current);
    }
    const { rows } = current;
    const [published, excluded, expected] = counts(tick);
    rows.push(
      <TableRow key={`${tick.startedAt}-${tick.runIds[0] ?? index}`} className='border-line'>
        <TableCell className={CELL}>
          <span className='block text-body text-ink-1'>{momentText(tick.startedAt, true)}</span>
          <span className='block text-label text-ink-3'>{agoText(tick.startedAt, observedAt)}</span>
        </TableCell>
        <TableCell className={CELL}>
          <span className='flex items-center gap-1.5'>
            <ToneTag tone='neutral'>{tickResultText(tick)}</ToneTag>
            {tick.outcome === 'failed' ? (
              <span className='text-label text-ink-2'>{tick.failureCategory}</span>
            ) : null}
          </span>
        </TableCell>
        <TableCell className={NUMBER}>{published}</TableCell>
        <TableCell className={NUMBER}>{excluded}</TableCell>
        <TableCell className={NUMBER}>{expected}</TableCell>
        <TableCell className={`${CELL} text-body text-ink-1`}>
          {tick.outcome === 'unfinished' ? '–' : durationText(tick.startedAt, tick.endedAt)}
        </TableCell>
        <TableCell
          className={`${CELL} max-w-72 truncate text-label text-ink-2`}
          title={tick.workflowName ?? undefined}
        >
          {tick.workflowName ?? '이름 없음'}
        </TableCell>
        <TableCell className={NUMBER}>{tick.runIds.length}</TableCell>
      </TableRow>
    );
  }
  return (
    <Table aria-labelledby='collection-ticks-title'>
      <TableHeader>
        <TableRow className='border-line'>
          <TableHead scope='col' className={HEAD}>
            시작
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            결과
          </TableHead>
          <TableHead scope='col' className={`${HEAD} text-right`}>
            발행
          </TableHead>
          <TableHead scope='col' className={`${HEAD} text-right`}>
            제외
          </TableHead>
          <TableHead scope='col' className={`${HEAD} text-right`}>
            기대
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            걸린 시간
          </TableHead>
          <TableHead scope='col' className={HEAD}>
            workflow
          </TableHead>
          <TableHead scope='col' className={`${HEAD} text-right`}>
            run 수
          </TableHead>
        </TableRow>
      </TableHeader>
      {days.map((day) => (
        <TableBody key={day.key}>
          <TableRow className='border-line bg-surface'>
            <TableHead
              scope='rowgroup'
              colSpan={COLUMNS}
              className='h-9 px-2.5 text-label font-bold text-ink-2'
            >
              {day.text}
            </TableHead>
          </TableRow>
          {day.rows}
        </TableBody>
      ))}
    </Table>
  );
}
