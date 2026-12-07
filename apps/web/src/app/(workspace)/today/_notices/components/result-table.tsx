/**
 * @module 책임: 결과 화면의 공고 표를 그린다 — 개찰일·기관과 공고명·낙찰 투찰률, 사업장마다 내가 넣은 값과 상태·낙찰과 차이, 그리고
 * eatbid 값 묶음(사업장마다 결과 한 단어와 값, 값이 없으면 그 까닭). 기관 이름과 끝의 열기 단추가 공고 상세로 간다.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

import type { ResultState } from '@/app/(workspace)/today/_utils/ledger-result';
import { NO_VALUE_WORD, STATE_WORD } from '@/app/(workspace)/today/_utils/result-words';
import type { EatbidCell, NoticeLine, OwnCell } from '../utils/present-notices';

const NUMBER = 'text-end tabular-nums';
/** eatbid 값 묶음의 옅은 바탕이다. 내 값과 섞여 읽히지 않게 묶음 전체를 한 띠로 둔다. */
const LANE = 'bg-brand-weak/50';
const CELL = 'h-13 px-1.5 align-middle text-body font-semibold whitespace-nowrap';
const SUB_HEAD = 'px-1.5 pt-1 pb-2.5 text-label font-semibold text-ink-2 whitespace-nowrap';

function OwnState({ state }: { readonly state: ResultState }) {
  if (state === 'won')
    return (
      <span className='inline-flex h-7 items-center gap-0.5 rounded-chip bg-brand px-2 text-label font-bold text-on-brand'>
        <Icons.check aria-hidden className='size-3.5' />
        낙찰
      </span>
    );
  return (
    <span className={cn('font-medium text-ink-2', state === 'below' && 'font-bold text-danger')}>
      {STATE_WORD[state]}
    </span>
  );
}

function OwnCells({ cell }: { readonly cell: OwnCell | null }) {
  if (cell === null)
    return (
      <>
        <td colSpan={3} className={cn(CELL, 'border-l border-line pl-2.5')}>
          <span className='sr-only'>안 넣음</span>
        </td>
      </>
    );
  return (
    <>
      <td
        className={cn(
          CELL,
          NUMBER,
          'border-l border-line pl-2.5',
          cell.state === 'won' && 'font-bold text-brand-strong'
        )}
      >
        {cell.value === null ? '' : `${cell.value}%`}
      </td>
      <td className={CELL}>
        <OwnState state={cell.state} />
      </td>
      <td className={cn(CELL, NUMBER, 'text-label font-medium text-ink-2')}>
        {cell.gap === null ? '' : `${cell.gap}%p`}
      </td>
    </>
  );
}

function eatbidTone(state: ResultState): string {
  if (state === 'won') return 'font-bold text-brand-strong';
  if (state === 'below') return 'font-bold text-danger';
  return 'font-medium text-ink-2';
}

function EatbidCellView({ cell, first }: { readonly cell: EatbidCell; readonly first: boolean }) {
  const className = cn(CELL, NUMBER, LANE, first && 'border-l border-line');
  if (cell.kind === 'not-bid')
    return (
      <td className={className}>
        <span className='sr-only'>안 넣음</span>
      </td>
    );
  if (cell.kind === 'none')
    return (
      <td className={cn(className, 'font-medium text-ink-2')}>{NO_VALUE_WORD[cell.reason]}</td>
    );
  return (
    <td className={className}>
      <span className={cn('mr-2.5 text-label', eatbidTone(cell.state))}>
        {STATE_WORD[cell.state]}
      </span>
      <span className='text-brand-strong'>{cell.value}%</span>
    </td>
  );
}

function Row({ line }: { readonly line: NoticeLine }) {
  return (
    <tr
      data-slot='result-row'
      className={cn(
        'border-t border-line/60 hover:bg-press/50',
        line.dayHead !== null && 'border-line'
      )}
    >
      <td className={cn(CELL, 'pl-5 text-label font-bold tabular-nums')}>
        <span className='sr-only'>{line.dayText}</span>
        {line.dayHead === null ? null : (
          <span aria-hidden>
            {line.dayHead.date}{' '}
            <span className='font-medium text-ink-2'>{line.dayHead.weekday}</span>
          </span>
        )}
      </td>
      <th scope='row' className={cn(CELL, 'max-w-0 truncate text-start')}>
        <Link href={line.href} className='font-bold hover:underline hover:underline-offset-3'>
          {line.organization}
        </Link>
        {line.title === null ? null : (
          <span title={line.title} className='ml-2 text-label font-medium text-ink-2'>
            {line.title}
          </span>
        )}
      </th>
      <td className={cn(CELL, NUMBER)}>{line.winning === null ? '' : `${line.winning}%`}</td>
      {line.own.map((cell, index) => (
        <OwnCells key={`own-${index}`} cell={cell} />
      ))}
      {line.eatbid.map((cell, index) => (
        <EatbidCellView key={`eatbid-${index}`} cell={cell} first={index === 0} />
      ))}
      <td className={cn(CELL, 'px-0 text-center')}>
        <Link
          href={line.href}
          aria-label={`${line.organization} 공고 자세히`}
          className='inline-grid size-8 place-items-center rounded-chip text-ink-3 hover:bg-press hover:text-ink-1'
        >
          <Icons.chevronRight aria-hidden className='size-5' />
        </Link>
      </td>
    </tr>
  );
}

function ColumnWidths({ businesses }: { readonly businesses: number }) {
  const each = Array.from({ length: businesses }, (_unused, index) => index);
  return (
    <colgroup>
      <col className='w-21' />
      <col />
      <col className='w-24' />
      {each.map((index) => (
        <ColumnGroupForOwn key={`own-${index}`} />
      ))}
      {each.map((index) => (
        <col key={`eatbid-${index}`} className={businesses > 1 ? 'w-34' : 'w-44'} />
      ))}
      <col className='w-10' />
    </colgroup>
  );
}

function ColumnGroupForOwn() {
  return (
    <>
      <col className='w-22' />
      <col className='w-22' />
      <col className='w-22' />
    </>
  );
}

export function ResultTable({
  lines,
  names,
  emptyText
}: {
  readonly lines: readonly NoticeLine[];
  readonly names: readonly string[];
  readonly emptyText: string;
}) {
  if (lines.length === 0)
    return (
      <p
        data-slot='result-empty'
        className='rounded-panel bg-card px-6 py-12 text-center text-body text-ink-2'
      >
        {emptyText}
      </p>
    );
  return (
    <section
      aria-label='개찰 공고 결과'
      data-slot='result-table'
      className='overflow-x-auto rounded-panel bg-card pb-1'
    >
      <table className='w-full table-fixed border-collapse [&_tbody_tr:first-child]:border-t-0'>
        <ColumnWidths businesses={names.length} />
        <thead>
          <tr>
            <td colSpan={3} aria-hidden='true' />
            {names.map((name) => (
              <th
                key={`own-${name}`}
                colSpan={3}
                scope='colgroup'
                className='truncate border-l border-line px-2.5 pt-3.5 text-start text-body font-bold'
              >
                {name}
                <span className='ml-2 text-label font-medium text-ink-2'>eaT에서 본 결과</span>
              </th>
            ))}
            <th
              colSpan={names.length}
              scope='colgroup'
              className={cn(
                'rounded-t-control border-l border-line px-2.5 pt-3.5 text-start text-body font-bold text-brand-strong',
                LANE
              )}
            >
              eatbid 값
              {/* 사업장이 하나면 묶음 폭이 좁아 한 줄에 못 든다. 그때만 둘째 줄로 내린다. */}
              <span
                className={cn(
                  'text-label font-medium text-ink-2',
                  names.length > 1 ? 'ml-2' : 'block'
                )}
              >
                그달 전에 계산해 둔 값
              </span>
            </th>
            <td aria-hidden='true' />
          </tr>
          <tr className='[&>th]:border-b [&>th]:border-line'>
            <th scope='col' className={cn(SUB_HEAD, 'pl-5 text-start')}>
              날짜
            </th>
            <th scope='col' className={cn(SUB_HEAD, 'text-start')}>
              공고
            </th>
            <th scope='col' className={cn(SUB_HEAD, 'text-end')}>
              낙찰 투찰률
            </th>
            {names.map((name) => (
              <OwnHeads key={`own-head-${name}`} />
            ))}
            {names.map((name, index) => (
              <th
                key={`eatbid-head-${name}`}
                scope='col'
                className={cn(
                  SUB_HEAD,
                  'truncate text-end text-brand-strong',
                  LANE,
                  index === 0 && 'border-l border-line'
                )}
              >
                {name}
              </th>
            ))}
            <th scope='col' className={SUB_HEAD}>
              <span className='sr-only'>열기</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <Row key={line.auctionId} line={line} />
          ))}
        </tbody>
      </table>
    </section>
  );
}

function OwnHeads() {
  return (
    <>
      <th scope='col' className={cn(SUB_HEAD, 'border-l border-line pl-2.5 text-end')}>
        내가 넣은 값
      </th>
      <th scope='col' className={cn(SUB_HEAD, 'text-start')}>
        상태
      </th>
      <th scope='col' className={cn(SUB_HEAD, 'text-end')}>
        낙찰과 차이
      </th>
    </>
  );
}
