/**
 * @module 책임: 펼친 `eatbid 값이었다면 낙찰` 칸에서 달마다 두 막대 — 실제 낙찰, 고른 방식이었다면 낙찰 — 와 그 아래 두 건수, 비교한 공고 수를 표로 그린다. 새
 * 기간의 숫자를 받는 동안에도 높이가 같아 아래 공고 목록이 움직이지 않는다.
 */
import type { SelectableValueMethod, ValueMethod } from '@eatbid/contracts/api/v1/me';
import type { CSSProperties, ReactNode } from 'react';

import { PairLanes } from '@/entities/value-method/components/pair-lanes';
import { SOURCE_NAME } from '@/entities/value-method/utils/selected-source';
import type { MonthPair } from '@/entities/value-method/utils/month-pairs';
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { Skeleton } from '@/shared/ui/skeleton';

import { MethodLabel } from '@/app/(workspace)/results/_components/method-label';
import { WidePanel } from '@/app/(workspace)/results/_components/wide-full';
import { methodText } from '@/app/(workspace)/results/_utils/methods';
import type { MonthStrip as Strip } from '../utils/month-strip';

const MARKS = ['bg-tile-won', 'bg-(--eb-eatbid)'] as const;

interface Picked {
  readonly method: ValueMethod;
  /** `eatbid 추천`과 합친 방식이다. */
  readonly sole: SelectableValueMethod | null;
}

export function MonthStrip({
  strip,
  method,
  sole
}: Picked & {
  /** 새 기간의 숫자를 받는 동안 null이다. */
  readonly strip: Strip | null;
}) {
  return (
    <WidePanel
      scrollKey={strip?.pairs[0]?.month}
      title={strip?.isCut ? `최근 ${strip.pairs.length}달 낙찰 건수` : '달마다 낙찰 건수'}
      tools={
        <p className='flex flex-wrap items-center gap-x-3 pt-0.5 text-table text-ink-2'>
          <LegendMark className={MARKS[0]}>실제 낙찰</LegendMark>
          <LegendMark className={MARKS[1]}>
            <MethodLabel method={method} sole={sole} />
          </LegendMark>
        </p>
      }
    >
      {strip === null ? (
        <Skeleton data-slot='strip-wait' className='w-full' />
      ) : (
        <StripTable strip={strip} method={method} sole={sole} />
      )}
    </WidePanel>
  );
}

function LegendMark({
  className,
  children
}: {
  readonly className: string;
  readonly children: ReactNode;
}) {
  return (
    <span className='flex items-center gap-1.5'>
      <span aria-hidden className={cn('size-2.5 rounded-badge', className)} />
      {children}
    </span>
  );
}

function StripTable({ strip: { pairs, years }, method, sole }: Picked & { readonly strip: Strip }) {
  const rows = [
    {
      name: '실제',
      title: '실제 낙찰',
      textOf: ({ actual }: Counted) => groupDigits(actual.count),
      className: 'font-bold text-caution'
    },
    {
      name: method === 'selected' ? 'eatbid' : SOURCE_NAME[method],
      title: methodText(method, sole),
      textOf: ({ replay }: Counted) => groupDigits(replay.count),
      className: 'font-bold text-eatbid'
    },
    {
      name: '비교한 공고',
      title: '비교한 공고',
      textOf: ({ compared }: Counted) => groupDigits(compared),
      className: 'text-ink-2'
    }
  ];
  return (
    <table
      ref={showLatest}
      aria-label='달마다 낙찰 건수'
      data-slot='strip-table'
      className='tabular-nums'
      style={{ '--columns': pairs.length } as CSSProperties}
    >
      <thead>
        {years.length === 0 ? null : (
          <tr>
            <th scope='col'>
              <span className='sr-only'>해</span>
            </th>
            {years.map(({ year, months }) => (
              <th key={year} scope='colgroup' colSpan={months}>
                <span>{year}년</span>
              </th>
            ))}
          </tr>
        )}
        <tr>
          <th scope='col'>
            <span className='sr-only'>달</span>
          </th>
          {pairs.map(({ month, label, counted }) => (
            <th key={month} scope='col'>
              <span data-slot='strip-bars'>
                {counted === null ? null : <PairLanes counted={counted} marks={MARKS} />}
              </span>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ name, title, textOf, className }) => (
          <tr key={title} className={className}>
            <th scope='row' aria-label={title}>
              {name}
            </th>
            {pairs.map(({ month, counted }) => (
              <td key={month}>{counted === null ? '–' : textOf(counted)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Counted = NonNullable<MonthPair['counted']>;

/** 표가 옆으로 넘치면 마지막 달이 보이는 자리에서 연다. */
function showLatest(table: HTMLTableElement | null) {
  const room = table?.closest('[data-slot="tile-sheet-scroll"]');
  if (room) room.scrollLeft = room.scrollWidth;
}
