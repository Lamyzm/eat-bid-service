/**
 * @module 책임: 사업장마다 이 공고의 eatbid 값과 내 값 칸을 그리고, 그 아래 최근 3개월 근거 한 줄(분모·낙찰 수)과 성적 화면으로 가는 길을 둔다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { BusinessScore, ScoreView } from '@/entities/auction-ledger/utils/ledger-score';
import { NO_VALUE_WORD, STATE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';

import type { Phase } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';
import type { BusinessValueRow, ValueCell } from '../utils/present-values';

/**
 * 내 값의 상태는 실제 결과라 칩으로, eatbid 값의 상태는 "이 값이었다면"이라 칩 없이 글자로만 둔다 — 낙찰 칩이 한 공고에 둘 보이면
 * 낙찰 업체가 둘로 읽힌다.
 */
function StateTag({
  cell,
  tone
}: {
  readonly cell: Extract<ValueCell, { kind: 'value' }>;
  readonly tone: 'ours' | 'mine';
}) {
  if (cell.state === null) return null;
  if (tone === 'ours')
    return (
      <span
        data-slot='value-state'
        data-state={cell.state}
        className={cn(
          'text-label font-semibold whitespace-nowrap',
          cell.state === 'below' ? 'text-danger' : 'text-ink-2'
        )}
      >
        {STATE_WORD[cell.state]}
      </span>
    );
  return (
    <span
      data-slot='value-state'
      data-state={cell.state}
      className={cn(
        'inline-flex h-7 items-center rounded-full px-2.5 text-label font-bold whitespace-nowrap',
        cell.state === 'won'
          ? 'bg-brand-weak text-brand-strong'
          : cell.state === 'below'
            ? 'bg-danger-weak text-danger'
            : 'bg-press text-ink-1'
      )}
    >
      {STATE_WORD[cell.state]}
    </span>
  );
}

function Cell({
  label,
  cell,
  tone
}: {
  readonly label: 'eatbid 값' | '내 값';
  readonly cell: ValueCell;
  readonly tone: 'ours' | 'mine';
}) {
  let body: ReactNode;
  switch (cell.kind) {
    case 'value':
      body = (
        <>
          <span
            className={cn(
              'text-title font-extrabold tabular-nums',
              tone === 'ours' ? 'text-brand-strong' : 'text-ink-1'
            )}
          >
            {cell.rate}%
          </span>
          <StateTag cell={cell} tone={tone} />
          {cell.won === null ? null : (
            <span className='text-label text-ink-2 tabular-nums'>{cell.won}</span>
          )}
          {cell.note === null ? null : (
            <span className='text-label font-semibold text-ink-2 tabular-nums'>{cell.note}</span>
          )}
        </>
      );
      break;
    case 'none':
      body = (
        <span className='text-body font-semibold text-ink-2'>{NO_VALUE_WORD[cell.reason]}</span>
      );
      break;
    case 'not-bid':
      body = <span className='text-body font-semibold text-ink-2'>안 넣음</span>;
      break;
    case 'unknown':
      body = <span className='text-body font-semibold text-ink-2'>모름</span>;
      break;
  }
  return (
    <div
      data-slot='value-cell'
      data-value={label}
      data-kind={cell.kind}
      className='flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-1'
    >
      <span
        className={cn(
          'w-16 text-label font-semibold',
          tone === 'ours' ? 'text-brand-strong' : 'text-ink-2'
        )}
      >
        {label}
      </span>
      {body}
    </div>
  );
}

/** 근거 줄은 결과 화면 성적 띠와 같은 분모를 문장으로 쓴다. */
function scoreLine(score: BusinessScore, range: string): string {
  if (score.compared === 0) return `최근 3개월(${range}) 견줄 공고가 아직 없어요.`;
  return `최근 3개월(${range}) 공고 ${formatCount(score.compared, '건')} 중 eatbid 값으로 ${formatCount(score.ours, '건')}, 내 값으로 ${formatCount(score.mine, '건')} 낙찰이에요.`;
}

function BusinessRow({ row }: { readonly row: BusinessValueRow }) {
  return (
    <section
      aria-labelledby={`value-${row.businessId}`}
      data-slot='business-value'
      className='grid items-center gap-x-4 gap-y-2 border-t border-line py-2.5 md:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1fr)]'
    >
      <h3 id={`value-${row.businessId}`} className='truncate text-body font-bold' title={row.name}>
        {row.name}
      </h3>
      <Cell label='eatbid 값' cell={row.eatbid} tone='ours' />
      {row.own === null ? null : <Cell label='내 값' cell={row.own} tone='mine' />}
    </section>
  );
}

/** 사업장마다 최근 3개월 근거 한 줄이다. 결과 화면 성적 띠와 같은 12달 장부·같은 함수로 센 수다. */
function Basis({ score }: { readonly score: ScoreView }) {
  return (
    <ul data-slot='value-basis' className='grid gap-1 border-t border-line pt-3'>
      {score.businesses.map((business) => (
        <li
          key={business.businessId}
          className='grid grid-cols-[11rem_minmax(0,1fr)] gap-x-4 text-label text-ink-2 tabular-nums'
        >
          <span className='truncate font-semibold text-ink-1'>{business.name}</span>
          <span>{scoreLine(business, score.rangeText)}</span>
        </li>
      ))}
    </ul>
  );
}

export function ValuesPanel({
  phase,
  rows,
  score
}: {
  readonly phase: Phase;
  readonly rows: readonly BusinessValueRow[];
  readonly score: ScoreView | null;
}) {
  return (
    <section
      aria-labelledby='values-title'
      data-slot='values-panel'
      className='grid content-start gap-3 rounded-panel bg-card px-7 py-5'
    >
      <div className='flex items-center justify-between gap-3'>
        <h2 id='values-title' className='text-body font-bold'>
          {phase === 'before-open' ? '넣을 값' : '사업장 값'}
        </h2>
        {score === null ? null : (
          <Link
            href='/review'
            className='inline-flex items-center gap-0.5 rounded-chip py-1.5 pr-1 pl-2.5 text-label font-semibold text-ink-2 hover:bg-press'
          >
            성적 보기
            <Icons.chevronRight aria-hidden className='size-5 text-ink-3' />
          </Link>
        )}
      </div>
      <div className='grid'>
        {rows.map((row) => (
          <BusinessRow key={row.businessId} row={row} />
        ))}
      </div>
      {score === null ? null : <Basis score={score} />}
    </section>
  );
}
