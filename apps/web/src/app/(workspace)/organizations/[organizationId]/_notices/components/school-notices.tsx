/**
 * @module 책임: 학교의 지난 공고 표를 그린다 — 개찰일·공고명·기초금액·참여 수·낙찰 값(업체·하한선), 넣은 사업장마다 내 값·상태·
 * 낙찰과 차이. 공고명과 줄 끝 단추가 공고 상세로 간다. 이 학교에 넣은 공고가 하나도 없으면 내 값 열을 통째로 뺀다.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { formatCount, formatPercent, formatWon } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';

import { STATE_WORD } from '@/entities/auction-ledger/utils/result-words';
import type {
  SchoolNoticeLine,
  SchoolOutcome,
  SchoolOwnLine
} from '../utils/present-school-notices';

const HEAD = 'px-2 pt-1 pb-2.5 text-label font-semibold text-ink-2 whitespace-nowrap';
const CELL = 'px-2 py-3 align-top text-body whitespace-nowrap';
const NUMBER = 'text-end tabular-nums';
const SUB = 'block text-label font-medium text-ink-2';

function WinningCell({
  outcome,
  floor
}: {
  readonly outcome: SchoolOutcome;
  readonly floor: string | null;
}) {
  const floorText = floor === null ? null : `하한선 ${formatPercent(floor)}`;
  if (outcome.kind !== 'awarded')
    return (
      <>
        <span className='font-semibold text-ink-2'>
          {outcome.kind === 'failed' ? STATE_WORD.failed : STATE_WORD.unknown}
        </span>
        {floorText === null ? null : <span className={SUB}>{floorText}</span>}
      </>
    );
  const winner =
    outcome.winner.kind === 'unknown' ? '업체 모름' : (outcome.winner.name ?? '업체 이름 없음');
  return (
    <>
      <span className='font-bold tabular-nums'>
        {outcome.value === null ? '모름' : formatPercent(outcome.value)}
      </span>
      <span className={cn(SUB, 'truncate')} title={winner}>
        {floorText === null ? winner : `${winner} · ${floorText}`}
      </span>
    </>
  );
}

function OwnState({ line }: { readonly line: SchoolOwnLine }) {
  if (line.state === 'won')
    return (
      <span className='inline-flex h-7 items-center gap-0.5 rounded-chip bg-brand px-2 text-label font-bold text-on-brand'>
        <Icons.check aria-hidden className='size-3.5' />
        낙찰
      </span>
    );
  if (line.state === 'below')
    return (
      <span className='inline-flex items-center gap-1.5 font-bold text-danger'>
        <span aria-hidden className='size-1.5 rounded-full bg-danger' />
        {STATE_WORD.below}
      </span>
    );
  return <span className='font-medium text-ink-2'>{STATE_WORD[line.state]}</span>;
}

/** 넣은 사업장마다 한 줄씩 세 칸(내 값·상태·차이)을 같은 높이로 쌓는다. */
function OwnCells({ own }: { readonly own: readonly SchoolOwnLine[] }) {
  if (own.length === 0)
    return (
      <td colSpan={3} className={CELL}>
        <span className='sr-only'>안 넣음</span>
      </td>
    );
  return (
    <>
      <td className={CELL}>
        {own.map((line) => (
          <span key={line.name} className='flex h-7 items-baseline justify-between gap-3'>
            <span className='truncate text-label text-ink-2'>{line.name}</span>
            <span
              className={cn('font-bold tabular-nums', line.state === 'won' && 'text-brand-strong')}
            >
              {line.value === null ? '모름' : formatPercent(line.value)}
            </span>
          </span>
        ))}
      </td>
      <td className={CELL}>
        {own.map((line) => (
          <span key={line.name} className='flex h-7 items-center'>
            <OwnState line={line} />
          </span>
        ))}
      </td>
      <td className={cn(CELL, NUMBER)}>
        {own.map((line) => (
          <span key={line.name} className='block h-7 leading-7 text-label text-ink-2'>
            {line.gap === null ? '' : `${line.gap}%p`}
          </span>
        ))}
      </td>
    </>
  );
}

function Row({ line, showOwn }: { readonly line: SchoolNoticeLine; readonly showOwn: boolean }) {
  return (
    <tr data-slot='school-notice-row' className='border-t border-line/60 hover:bg-press/50'>
      <td className={cn(CELL, 'pl-6')}>
        <span className='font-bold tabular-nums'>{line.dateText}</span>
        <span className={SUB}>({line.weekday})</span>
      </td>
      <th scope='row' className={cn(CELL, 'max-w-0 text-start font-normal')}>
        <Link
          href={line.href}
          title={line.title ?? undefined}
          className='block truncate font-semibold hover:underline hover:underline-offset-3'
        >
          {line.title ?? '공고 이름 모름'}
        </Link>
      </th>
      <td className={cn(CELL, NUMBER)}>{formatWon(line.baseAmount)}</td>
      <td className={cn(CELL, NUMBER)}>{formatCount(line.bidderCount, '곳')}</td>
      <td className={cn(CELL, 'max-w-0 pl-5')}>
        <WinningCell outcome={line.outcome} floor={line.floor} />
      </td>
      {showOwn ? <OwnCells own={line.own} /> : null}
      <td className={cn(CELL, 'px-0 text-center')}>
        <Link
          href={line.href}
          aria-label={`${line.dateText} 공고 자세히`}
          className='inline-grid size-8 place-items-center rounded-chip text-ink-3 hover:bg-press hover:text-ink-1'
        >
          <Icons.chevronRight aria-hidden className='size-5' />
        </Link>
      </td>
    </tr>
  );
}

export function SchoolNotices({
  lines,
  windowText
}: {
  readonly lines: readonly SchoolNoticeLine[];
  readonly windowText: string;
}) {
  const showOwn = lines.some((line) => line.own.length > 0);
  return (
    <section
      aria-labelledby='school-notices-title'
      data-slot='school-notices'
      className='grid gap-2 overflow-x-auto rounded-panel bg-card pt-5 pb-2'
    >
      <div className='flex flex-wrap items-baseline gap-x-3 px-7'>
        <h2 id='school-notices-title' className='text-body font-bold'>
          지난 공고
        </h2>
        <p className='text-label text-ink-2 tabular-nums'>
          공고 {formatCount(lines.length)} · {windowText}
        </p>
      </div>
      <table className='w-full table-fixed border-collapse'>
        <caption className='sr-only'>지난 공고. 개찰일 최근순</caption>
        <colgroup>
          <col className='w-28' />
          <col />
          <col className='w-32' />
          <col className='w-18' />
          <col className='w-60' />
          {showOwn ? (
            <>
              <col className='w-56' />
              <col className='w-28' />
              <col className='w-24' />
            </>
          ) : null}
          <col className='w-12' />
        </colgroup>
        <thead>
          <tr className='border-b border-line'>
            <th scope='col' className={cn(HEAD, 'pl-6 text-start')}>
              개찰일
            </th>
            <th scope='col' className={cn(HEAD, 'text-start')}>
              공고
            </th>
            <th scope='col' className={cn(HEAD, 'text-end')}>
              기초금액
            </th>
            <th scope='col' className={cn(HEAD, 'text-end')}>
              참여
            </th>
            <th scope='col' className={cn(HEAD, 'pl-5 text-start')}>
              낙찰 값 · 업체 · 하한선
            </th>
            {showOwn ? (
              <>
                <th scope='col' className={cn(HEAD, 'text-start')}>
                  내 값
                </th>
                <th scope='col' className={cn(HEAD, 'text-start')}>
                  상태
                </th>
                <th scope='col' className={cn(HEAD, 'text-end')}>
                  낙찰과 차이
                </th>
              </>
            ) : null}
            <th scope='col' className={HEAD}>
              <span className='sr-only'>공고 상세</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <Row key={line.auctionId} line={line} showOwn={showOwn} />
          ))}
        </tbody>
      </table>
    </section>
  );
}
