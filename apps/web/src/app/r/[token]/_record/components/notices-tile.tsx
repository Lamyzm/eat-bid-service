/** @module 책임: 넣은 공고 전부를 한 건에 한 칸씩 낙찰, 하한선 위, 하한미달로 나눠 달마다 그린다(ADR 0163). */
import type { FirmRecordMonth, FirmRecordTotals } from '@eatbid/contracts/api/v1/firm-records';

import { monthNumber } from '@/shared/lib/kst-text';
import { formatSharePercent, groupDigits } from '@/shared/lib/number-format';

import { CELL_DASH, cellPaths, rowsOf, type KindCount } from '../utils/cell-runs';
import { RecordKey, RecordTile } from './record-tile';
import './month-pictures.css';

const TITLE_ID = 'record-notices';
/** 좁은 꼴은 한 달이 가로 줄이고 넓은 꼴은 한 달이 세로 기둥이다. */
const ROW_COLUMNS = 42;
const PILLAR_COLUMNS = 8;

const aboveFloorOf = ({
  bidCount,
  awardedCount,
  belowFloorCount
}: Pick<FirmRecordMonth, 'bidCount' | 'awardedCount' | 'belowFloorCount'>) =>
  Math.max(0, bidCount - awardedCount - belowFloorCount);

export function NoticesTile({
  totals,
  months
}: {
  readonly totals: FirmRecordTotals;
  readonly months: readonly FirmRecordMonth[];
}) {
  const belowShare =
    totals.belowFloorCount === 0
      ? ''
      : ` (${formatSharePercent(((totals.belowFloorCount / totals.bidCount) * 100).toFixed(3))})`;
  return (
    <RecordTile name='notices' tone='grey' labelledBy={TITLE_ID}>
      <div data-slot='record-lead'>
        <h2 id={TITLE_ID}>공고 하나가 한 칸이에요</h2>
        <ul data-slot='notice-kinds' className='tabular-nums'>
          <li>
            <RecordKey name='awarded' />
            낙찰 {groupDigits(totals.awardedCount)}
          </li>
          <li>
            <RecordKey name='above-floor' />
            하한선 위 {groupDigits(aboveFloorOf(totals))}
          </li>
          <li>
            <RecordKey name='below-floor' />
            하한미달 {groupDigits(totals.belowFloorCount)}
            {belowShare}
          </li>
        </ul>
      </div>
      <div data-slot='record-picture'>
        <NoticeMonths months={months} />
      </div>
    </RecordTile>
  );
}

function NoticeMonths({ months }: { readonly months: readonly FirmRecordMonth[] }) {
  const pillarRows = Math.max(1, ...months.map(({ bidCount }) => rowsOf(bidCount, PILLAR_COLUMNS)));
  return (
    <div data-slot='notice-board'>
      <div aria-hidden data-slot='notice-labels'>
        <span>넣음</span>
        <span>낙찰</span>
      </div>
      <ol aria-label='달마다 넣은 공고 수와 낙찰 수' data-slot='notice-months'>
        {months.map((month) => {
          const counts: readonly KindCount[] = [
            { kind: 'awarded', count: month.awardedCount },
            { kind: 'above-floor', count: aboveFloorOf(month) },
            { kind: 'below-floor', count: month.belowFloorCount }
          ];
          return (
            <li key={month.month}>
              <NoticeCells
                counts={counts}
                fill='down'
                columns={ROW_COLUMNS}
                rows={Math.max(1, rowsOf(month.bidCount, ROW_COLUMNS))}
              />
              <NoticeCells
                counts={[...counts].reverse()}
                fill='up'
                columns={PILLAR_COLUMNS}
                rows={pillarRows}
              />
              <b>{monthNumber(month.month)}월</b>
              <span>
                <span className='sr-only'>넣음 </span>
                {groupDigits(month.bidCount)}
              </span>
              <span data-part='awarded' data-none={month.awardedCount === 0 ? '' : undefined}>
                <span className='sr-only'>낙찰 </span>
                {month.awardedCount}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function NoticeCells({
  counts,
  fill,
  columns,
  rows
}: {
  readonly counts: readonly KindCount[];
  readonly fill: 'down' | 'up';
  readonly columns: number;
  readonly rows: number;
}) {
  return (
    <svg aria-hidden data-slot='notice-cells' data-fill={fill} viewBox={`0 0 ${columns} ${rows}`}>
      {cellPaths(counts, { columns, rows, fill }).map(({ kind, path }) => (
        <path key={kind} data-key={kind} d={path} strokeDasharray={CELL_DASH} />
      ))}
    </svg>
  );
}
