/** @module 책임: 달이나 해를 열로 세운 표를 그린다. 열 머리가 막대 그림이고, 누르면 여섯 칸의 기간이 그 달이나 해로 바뀐다. */
'use client';

import type { SelectableValueMethod, ValueMethod } from '@eatbid/contracts/api/v1/me';
import type { CSSProperties, ReactNode } from 'react';

import {
  monthSource,
  SOURCE_NAME,
  shownMethods,
  type SelectedSource
} from '@/entities/value-method/utils/selected-source';
import { cn } from '@/shared/lib/cn';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { MethodLabel } from '@/app/(workspace)/results/_components/method-label';
import { methodText } from '@/app/(workspace)/results/_utils/methods';
import { OTHERS, othersCount } from '@/app/(workspace)/results/_utils/results';
import { shareText } from '@/app/(workspace)/results/_utils/share';
import { isPicked, tallest, type TrendColumn, type TrendSeries } from '../utils/trend-series';
import './trend.css';

interface TrendRow {
  readonly key: string;
  readonly name: ReactNode;
  readonly text: (column: TrendColumn) => string;
  readonly tone?: 'won' | 'eatbid';
}

const RESULT_ROWS: readonly TrendRow[] = [
  { key: 'entered', name: '넣은 공고', text: ({ figures }) => groupDigits(figures.entered) },
  { key: 'won', name: '실제 낙찰', text: ({ figures }) => groupDigits(figures.won), tone: 'won' },
  { key: 'rate', name: '낙찰률', text: ({ figures }) => shareText(figures.won, figures.entered) },
  { key: 'above', name: '하한 위', text: ({ figures }) => groupDigits(figures.aboveFloor) },
  { key: 'below', name: '하한미달', text: ({ figures }) => groupDigits(figures.belowFloor) }
];

/** 한 달에라도 있을 때만 세운다. */
const OTHERS_ROW: TrendRow = {
  key: 'others',
  name: OTHERS,
  text: ({ figures }) => groupDigits(othersCount(figures))
};

/** 그달의 `eatbid 추천`과 같은 방식이다. */
function sourceText(source: SelectedSource, { key }: TrendColumn): string {
  const method = monthSource(source, key);
  return method === null ? '–' : SOURCE_NAME[method];
}

function valueRows({ source, columns }: TrendSeries): readonly TrendRow[] {
  const { sole } = source;
  const lines = shownMethods(sole).map(
    (method): TrendRow => ({
      key: method,
      name: <MethodLabel method={method} sole={sole} />,
      text: ({ replay }) => (replay === null ? '–' : groupDigits(replay.won[method])),
      tone: 'eatbid'
    })
  );
  return [
    ...lines,
    // 섞인 구간에서만 어느 달이 어느 방식인지 적는다. 연도별 열에는 달이 없다.
    ...(sole === null && columns.some((column) => sourceText(source, column) !== '–')
      ? [
          {
            key: 'source',
            name: '추천 방식',
            text: (column: TrendColumn) => sourceText(source, column)
          }
        ]
      : []),
    {
      key: 'compared',
      name: '비교한 공고',
      text: ({ replay }) => (replay === null ? '–' : groupDigits(replay.compared))
    }
  ];
}

export function TrendTable({ series }: { readonly series: TrendSeries }) {
  const { columns, source } = series;
  const { method, sole } = useMethod(source.sole);
  const { period, pickPeriod } = usePeriod();
  const most = tallest(columns, method);
  const rows = [
    ...RESULT_ROWS,
    ...(columns.some(({ figures }) => othersCount(figures) > 0) ? [OTHERS_ROW] : []),
    ...valueRows(series)
  ];
  return (
    <div ref={showPicked} data-slot='trend-room'>
      <table
        data-slot='trend-table'
        data-merged={sole === null ? undefined : true}
        data-wide={most >= 100 || undefined}
        style={{ '--columns': columns.length, '--rows': rows.length } as CSSProperties}
        className='text-table tabular-nums'
      >
        <thead>
          <tr>
            <td className='align-bottom'>
              <Legend method={method} sole={sole} />
            </td>
            {columns.map((column) => (
              <th key={column.key} scope='col' data-picked={isPicked(column, period) || undefined}>
                <Bars
                  column={column}
                  method={method}
                  methodName={methodText(method, sole)}
                  most={most}
                  picked={isPicked(column, period)}
                  onPick={() => pickPeriod(column.period)}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, name, text, tone }) => (
            <tr
              key={key}
              className={cn(
                tone === 'won' && 'font-bold text-caution',
                tone === 'eatbid' && 'text-eatbid',
                key === method && 'font-bold'
              )}
            >
              <th scope='row'>{name}</th>
              {columns.map((column) => (
                <td key={column.key} data-picked={isPicked(column, period) || undefined}>
                  {text(column)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 표가 옆으로 넘치는 좁은 창에서는 고른 달이 보이는 자리에서 연다. */
function showPicked(room: HTMLDivElement | null) {
  const picked = room?.querySelector('th[data-picked]');
  if (!room || !picked) return;
  const beyond = picked.getBoundingClientRect().right - room.getBoundingClientRect().right;
  if (beyond > 0) room.scrollLeft += beyond;
}

function Legend({
  method,
  sole
}: {
  readonly method: ValueMethod;
  readonly sole: SelectableValueMethod | null;
}) {
  return (
    <p className='grid gap-1 pb-7 text-ink-2'>
      <span className='flex items-center gap-1.5'>
        <span aria-hidden className='size-2.5 rounded-badge bg-tile-won' />
        실제 낙찰
      </span>
      <span className='flex items-center gap-1.5'>
        <span aria-hidden className='size-2.5 rounded-badge bg-(--eb-eatbid)' />
        <MethodLabel method={method} sole={sole} />
      </span>
    </p>
  );
}

function Bars({
  column: { label, title, figures, replay },
  method,
  methodName,
  most,
  picked,
  onPick
}: {
  readonly column: TrendColumn;
  readonly method: ValueMethod;
  readonly methodName: string;
  readonly most: number;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  return (
    <Button
      variant='ghost'
      interaction='quiet'
      aria-pressed={picked}
      aria-label={`${title} 실제 낙찰 ${formatCount(figures.won)}${
        replay === null ? '' : `, ${methodName} ${formatCount(replay.won[method])}`
      }`}
      className='absolute inset-0 grid h-auto w-auto grid-rows-[minmax(0,1fr)_1.625rem] gap-0 rounded-row p-0 text-table hover:bg-press focus-visible:-outline-offset-2'
      onClick={onPick}
    >
      <span className='flex h-full items-end justify-center gap-0.5'>
        <Bar count={figures.won} most={most} className='bg-tile-won'>
          {groupDigits(figures.won)}
        </Bar>
        {replay === null ? null : (
          <Bar count={replay.won[method]} most={most} className='bg-(--eb-eatbid)'>
            {groupDigits(replay.won[method])}
          </Bar>
        )}
      </span>
      <span className='self-center font-bold text-ink-1'>{label}</span>
    </Button>
  );
}

function Bar({
  count,
  most,
  className,
  children
}: {
  readonly count: number;
  readonly most: number;
  readonly className: string;
  readonly children: ReactNode;
}) {
  return (
    <span className='flex h-full flex-col items-center justify-end font-bold text-ink-1'>
      {children}
      <span
        className={cn('mt-0.5 min-h-0.5 rounded-t-badge', className)}
        style={{ width: 'var(--bar)', height: `calc((100% - 1.5rem) * ${count / most})` }}
      />
    </span>
  );
}
