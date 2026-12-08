'use client';

/**
 * @module 책임: 이 공고 명단 표를 그리고 접힌 개찰 순위 구간을 누르면 그 자리에서 편다. 내 사업장 줄과 낙찰 줄을 글자 표지로 구별한다.
 */
import { Fragment, useState } from 'react';

import { STATE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

import type { RosterItem, RosterLine, RosterView } from '../utils/present-roster';

const COLUMNS = 6;

function Line({ line }: { readonly line: RosterLine }) {
  return (
    <tr
      data-slot='roster-line'
      data-state={line.state}
      data-mine={line.mine ? 'true' : undefined}
      className={cn('border-t border-line', line.state === 'won' && 'bg-brand-weak')}
    >
      <td className='py-2.5 pr-3 text-end text-label text-ink-2 tabular-nums'>{line.rankText}</td>
      <th scope='row' className='py-2.5 pr-3 text-start text-label font-semibold'>
        <span className='inline-flex flex-wrap items-center gap-2'>
          {line.name}
          {line.mine ? (
            <span className='rounded-chip bg-card px-1.5 text-label font-bold text-brand-strong ring-1 ring-brand'>
              내 사업장
            </span>
          ) : null}
        </span>
      </th>
      <td
        className={cn(
          'py-2.5 pr-3 text-end text-label font-bold tabular-nums',
          line.state === 'won' ? 'text-brand-strong' : line.state === 'below' ? 'text-danger' : ''
        )}
      >
        {line.rate === null ? '–' : `${line.rate}%`}
      </td>
      <td className='py-2.5 pr-3 text-end text-label text-ink-2 tabular-nums'>{line.won ?? '–'}</td>
      <td
        className={cn(
          'py-2.5 pr-3 pl-6 text-label',
          line.state === 'won' && 'font-bold text-brand-strong',
          line.state === 'below' && 'font-semibold text-danger'
        )}
      >
        {line.state === 'unknown' ? '–' : STATE_WORD[line.state]}
      </td>
      <td className='py-2.5 text-end text-label text-ink-2 tabular-nums'>{line.gap ?? ''}</td>
    </tr>
  );
}

function Item({
  item,
  open,
  onOpen
}: {
  readonly item: RosterItem;
  readonly open: boolean;
  readonly onOpen: () => void;
}) {
  if (item.kind === 'line') return <Line line={item} />;
  if (item.kind === 'floor')
    return (
      <tr data-slot='roster-floor' className='border-t border-line'>
        <td
          colSpan={COLUMNS}
          className='border-b-2 border-dashed border-danger py-1.5 text-label font-semibold text-danger tabular-nums'
        >
          {item.text}
        </td>
      </tr>
    );
  if (open)
    return (
      <>
        {item.lines.map((line) => (
          <Line key={line.key} line={line} />
        ))}
      </>
    );
  return (
    <tr className='border-t border-line'>
      <td colSpan={COLUMNS} className='py-1'>
        <button
          type='button'
          onClick={onOpen}
          className='inline-flex w-full items-center justify-center gap-1 rounded-control py-1.5 text-label font-semibold text-ink-2 hover:bg-press'
        >
          {item.text}
          <Icons.chevronDown aria-hidden className='size-4' />
        </button>
      </td>
    </tr>
  );
}

export function RosterTable({ view }: { readonly view: RosterView }) {
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  return (
    <table data-slot='roster-table' className='w-full border-collapse'>
      <colgroup>
        <col className='w-24' />
        <col />
        <col className='w-36' />
        <col className='w-36' />
        <col className='w-28' />
        <col className='w-32' />
      </colgroup>
      <caption className='sr-only'>이 공고 명단, 개찰 순위순</caption>
      <thead>
        <tr className='text-label text-ink-2'>
          <th scope='col' className='w-16 pb-2 pr-3 text-end font-semibold'>
            개찰 순위
          </th>
          <th scope='col' className='pb-2 pr-3 text-start font-semibold'>
            업체
          </th>
          <th scope='col' className='pb-2 pr-3 text-end font-semibold'>
            기초금액 대비
          </th>
          <th scope='col' className='pb-2 pr-3 text-end font-semibold'>
            금액
          </th>
          <th scope='col' className='pb-2 pr-3 pl-6 text-start font-semibold'>
            결과
          </th>
          <th scope='col' className='pb-2 text-end font-semibold'>
            낙찰과 차이
          </th>
        </tr>
      </thead>
      <tbody>
        {view.items.map((item) => (
          <Fragment key={item.key}>
            <Item
              item={item}
              open={opened.has(item.key)}
              onOpen={() => setOpened((current) => new Set([...current, item.key]))}
            />
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
