/** @module 책임: 달이나 해를 열로 세운 표를 그린다. 열 머리가 막대 그림이고, 누르면 여섯 칸의 기간이 그 달이나 해로 바뀐다. */
'use client';

import type { ValueMethod } from '@eatbid/contracts/api/v1/me';
import type { CSSProperties, ReactNode } from 'react';

import {
  monthSource,
  SOURCE_NAME,
  shownMethods,
  type SelectedSource
} from '@/entities/value-method/utils/selected-source';
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';

import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { MethodLabel } from '@/app/(workspace)/results/_components/method-label';
import { methodText } from '@/app/(workspace)/results/_utils/methods';
import { OTHERS, othersCount } from '@/app/(workspace)/results/_utils/results';
import { shareText } from '@/app/(workspace)/results/_utils/share';
import {
  isPicked,
  tallest,
  trendBars,
  type ComparedWins,
  type TrendColumn,
  type TrendSeries
} from '../utils/trend-series';
import { TrendBarsButton, TrendLegend } from './trend-head';
import './trend.css';

interface TrendRow {
  readonly key: string;
  readonly name: ReactNode;
  readonly text: (column: TrendColumn) => string;
  /** 막대와 같은 수의 줄만 막대 색을 쓴다. */
  readonly tone?: 'all-won' | 'won' | 'eatbid';
}

/** 넣은 공고 전체의 결과다. */
const RESULT_ROWS: readonly TrendRow[] = [
  { key: 'entered', name: '넣은 공고', text: ({ figures }) => groupDigits(figures.entered) },
  {
    key: 'won',
    name: '실제 낙찰',
    text: ({ figures }) => groupDigits(figures.won),
    tone: 'all-won'
  },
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

const countText =
  (method: ValueMethod, countOf: (wins: ComparedWins) => number) =>
  ({ methods }: TrendColumn): string => {
    const wins = methods[method];
    return wins === null ? '–' : groupDigits(countOf(wins));
  };

/** 방식마다 값이 있는 공고 안에서 센 수다. 앞의 두 줄은 막대와 같이 고른 방식의 것이다. */
function valueRows({ source, columns }: TrendSeries, picked: ValueMethod): readonly TrendRow[] {
  const { sole } = source;
  const lines = shownMethods(sole).map(
    (method): TrendRow => ({
      key: method,
      name: <MethodLabel method={method} sole={sole} />,
      text: countText(method, ({ replay }) => replay),
      tone: 'eatbid'
    })
  );
  return [
    { key: 'compared', name: '비교한 공고', text: countText(picked, ({ compared }) => compared) },
    {
      key: 'compared-won',
      name: '그중 실제 낙찰',
      text: countText(picked, ({ actual }) => actual),
      tone: 'won'
    },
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
      : [])
  ];
}

export function TrendTable({ series }: { readonly series: TrendSeries }) {
  const { columns, source } = series;
  const { method, sole } = useMethod(source.sole);
  const { period, pickPeriod } = usePeriod();
  const bars = trendBars(series, method);
  const most = tallest(bars);
  const rows = [
    ...RESULT_ROWS,
    ...(columns.some(({ figures }) => othersCount(figures) > 0) ? [OTHERS_ROW] : []),
    ...valueRows(series, method)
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
              <TrendLegend method={method} sole={sole} isPair={series.methods[method] !== null} />
            </td>
            {columns.map((column, index) => (
              <th key={column.key} scope='col' data-picked={isPicked(column, period) || undefined}>
                <TrendBarsButton
                  column={column}
                  bars={bars[index] ?? { kind: 'none' }}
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
                tone === 'all-won' && 'font-bold',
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

/** 표가 옆으로 넘치는 좁은 창에서는 고른 달이 보이는 자리에서 연다. 한 열을 더 넘겨 고른 달이 세로 스크롤 막대에 가리지 않게 한다. */
function showPicked(room: HTMLDivElement | null) {
  const picked = room?.querySelector('th[data-picked]')?.getBoundingClientRect();
  if (!room || !picked) return;
  const beyond = picked.right - room.getBoundingClientRect().right;
  if (beyond > 0) room.scrollLeft += beyond + picked.width;
}
