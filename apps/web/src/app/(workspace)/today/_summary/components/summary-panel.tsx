/**
 * @module 책임: 결과 화면의 사업장 칸을 그린다 — 기간 전체 공고 수, 사업장마다 그 기간 낙찰 큰 숫자, 내 값과 eatbid 값의
 * 상태별 건수(분모와 함께), 누르면 그 상태의 공고만 남기는 칸과 되돌리는 단추.
 */
import Link from 'next/link';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { cn } from '@/shared/lib/cn';

import type { ResultState } from '@/entities/auction-ledger/utils/ledger-result';
import { STATE_WORD } from '@/entities/auction-ledger/utils/result-words';
import type { BusinessSummary, SummaryView } from '../utils/present-summary';

const CELL =
  'inline-flex h-8 items-center justify-between gap-2 rounded-chip px-2.5 text-label font-medium text-ink-2';

function valueTone(state: ResultState, count: number): string {
  if (count === 0) return 'text-ink-2';
  if (state === 'won') return 'text-brand-strong';
  if (state === 'below') return 'text-danger';
  return 'text-ink-1';
}

function OwnRow({ business }: { readonly business: BusinessSummary }) {
  return (
    <>
      <span className='flex items-baseline gap-1.5 text-label font-semibold whitespace-nowrap text-ink-2'>
        내 값<span className='font-medium tabular-nums'>{formatCount(business.bid)}</span>
      </span>
      {business.own.map((chip) => (
        <Link
          key={chip.state}
          href={chip.href}
          aria-current={chip.pressed ? 'true' : undefined}
          aria-label={`${business.name} 내 값 ${STATE_WORD[chip.state]} ${formatCount(chip.count)}`}
          className={cn(
            CELL,
            'hover:bg-press aria-[current=true]:bg-brand aria-[current=true]:text-on-brand',
            chip.state === 'won' && chip.count > 0 && 'bg-brand-weak font-bold text-brand-strong'
          )}
        >
          <span>{STATE_WORD[chip.state]}</span>
          <span
            className={cn(
              'font-bold tabular-nums',
              valueTone(chip.state, chip.count),
              chip.pressed && 'text-on-brand'
            )}
          >
            {groupDigits(chip.count)}
          </span>
        </Link>
      ))}
    </>
  );
}

function EatbidRow({ business }: { readonly business: BusinessSummary }) {
  return (
    <>
      <span className='mt-1 flex items-baseline gap-1.5 text-label font-semibold whitespace-nowrap text-brand-strong'>
        eatbid 값
        <span className='font-medium text-ink-2 tabular-nums'>{formatCount(business.valued)}</span>
      </span>
      {business.eatbid.map((cell) => (
        <span
          key={cell.state}
          className={cn(CELL, 'mt-1 rounded-none shadow-[inset_0_-2px_0_var(--color-brand-weak)]')}
        >
          <span>{STATE_WORD[cell.state]}</span>
          <span className={cn('font-bold tabular-nums', valueTone(cell.state, cell.count))}>
            {groupDigits(cell.count)}
          </span>
        </span>
      ))}
    </>
  );
}

function BusinessBlock({
  business,
  scopeText
}: {
  readonly business: BusinessSummary;
  readonly scopeText: string;
}) {
  return (
    <div
      data-slot='summary-business'
      className='grid grid-cols-[10rem_10rem_repeat(5,minmax(0,7.5rem))] items-center gap-x-1 py-2 [&+&]:border-t [&+&]:border-line'
    >
      {/* 이름 칸은 10rem 한 줄이다. 긴 업체 이름이 두 줄로 꺾이며 옆 `내 값` 칸 위로 넘치던 것(#971)을 줄임표로 막고, 온 이름은
          마우스와 낭독에 남긴다. */}
      <div className='row-span-2 grid min-w-0 content-center gap-0.5'>
        <span className='truncate text-body font-bold' title={business.name}>
          {business.name}
        </span>
        <span className='flex items-baseline gap-2 text-label text-ink-2'>
          {scopeText} 낙찰
          <span
            data-slot='summary-won'
            className={cn(
              'text-value leading-none font-bold tabular-nums',
              business.won > 0 ? 'text-brand-strong' : 'text-ink-2'
            )}
          >
            {formatCount(business.won)}
          </span>
        </span>
      </div>
      <OwnRow business={business} />
      {business.own.length < 5 ? (
        <span aria-hidden style={{ gridColumn: `span ${5 - business.own.length}` }} />
      ) : null}
      <EatbidRow business={business} />
    </div>
  );
}

export function SummaryPanel({
  view,
  scopeText
}: {
  readonly view: SummaryView;
  readonly scopeText: string;
}) {
  return (
    <section
      aria-label='사업장별 상태'
      data-slot='summary-panel'
      className='grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-7 rounded-panel bg-card px-6 py-2'
    >
      <Link
        href={view.allHref}
        aria-current={view.filtered ? undefined : 'true'}
        className='grid self-stretch content-center gap-0.5 border-r border-line pr-6 pl-1 text-label font-semibold text-ink-2'
      >
        <span className='whitespace-nowrap'>{scopeText} 공고</span>
        <span
          className={cn(
            'text-title font-bold tabular-nums',
            view.filtered ? 'text-ink-2' : 'text-ink-1'
          )}
        >
          {formatCount(view.total)}
        </span>
      </Link>
      <div className='grid'>
        {view.businesses.map((business) => (
          <BusinessBlock key={business.businessId} business={business} scopeText={scopeText} />
        ))}
      </div>
      {view.filter === null ? null : (
        <div
          role='status'
          className='col-span-2 mt-1 mb-2 flex items-center gap-3 rounded-control bg-brand-weak py-2 pr-2 pl-4 text-label font-semibold text-brand-strong'
        >
          <span>
            {view.filter.name} · {STATE_WORD[view.filter.state]}
          </span>
          <Link
            href={view.allHref}
            className='ml-auto inline-flex h-9 items-center rounded-chip bg-panel px-3.5 font-bold'
          >
            전체 보기
          </Link>
        </div>
      )}
    </section>
  );
}
