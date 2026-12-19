/**
 * @module 책임: 개찰 뒤 오른쪽 따라오는 `내 결과` 칸 — 사업장마다 번호·줄 앞 모양·내 값·결과 줄·개찰 당시 eatbid 값, 접은 `안 넣음 N곳`, `결과에서
 * 보기` 링크 — 을 그린다. 줄을 가리키거나 초점을 주면 값 자리 그림의 짝 표지가 함께 강조된다.
 */
'use client';

import Link from 'next/link';

import { RowMark } from '@/entities/row-mark/components/row-mark';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible';
import { Icons } from '@/shared/ui/icons';

import type { PairedHighlight } from '../hooks/use-paired-highlight';
import type { MyResultView, MyResultsView } from '../utils/post-view';

function Result({
  result,
  highlight
}: {
  readonly result: MyResultView;
  readonly highlight: PairedHighlight;
}) {
  const active = highlight.businessId === result.businessId;
  return (
    <li className='border-b border-line last:border-b-0'>
      {/* 그림 번호 표지와 짝을 잇는 줄이라 초점을 받는 단추다 — 가리키거나 초점을 주면 짝이 강조된다. 켜고 끄는 토글이 아니라서
          `aria-pressed`를 달지 않는다. 단추 안에는 phrasing 요소만 두므로 줄은 block span이다. */}
      <button
        type='button'
        data-active={active}
        data-slot='my-result'
        data-business-id={result.businessId}
        onPointerEnter={() => highlight.enter(result.businessId)}
        onPointerLeave={highlight.leave}
        onFocus={() => highlight.enter(result.businessId)}
        onBlur={highlight.leave}
        onClick={() => highlight.enter(result.businessId)}
        className={cn(
          'grid w-full min-w-0 grid-cols-1 gap-1 rounded-row px-2 py-3 text-left outline-none focus-visible:outline-2 focus-visible:outline-brand',
          active && 'bg-press'
        )}
      >
        <span className='flex items-center justify-between gap-3'>
          <span className='flex min-w-0 items-center gap-2 text-label font-semibold text-ink-1'>
            <span className='w-5 shrink-0 text-center text-table font-bold text-ink-3 tabular-nums'>
              {result.number}
            </span>
            <RowMark kind={result.mark} />
            <span className='truncate' title={result.name}>
              {result.name}
            </span>
          </span>
          {result.statusText === null ? null : (
            <span className='shrink-0 text-label font-semibold text-ink-2'>
              {result.statusText}
            </span>
          )}
          {result.valueText === null ? null : (
            <span
              className={cn(
                'shrink-0 text-label font-bold tabular-nums',
                result.under ? 'text-danger' : 'text-ink-1'
              )}
            >
              {result.valueText}
            </span>
          )}
        </span>
        {result.lines.map((line) => (
          <span key={line} className='block pl-7 text-table text-ink-2'>
            {line}
          </span>
        ))}
        {/* 명단이 오면 그 자리에 서는 글줄과 같은 높이로 잡는다 — 같은 글자 크기 줄 안에 빈칸 막대를 둔다. 단추 안이라 span이다. */}
        {Array.from({ length: result.pendingLines }, (_unused, index) => (
          <span key={index} aria-hidden className='block pl-7 text-table'>
            <span className='inline-block w-30 animate-pulse rounded-md bg-muted'>&nbsp;</span>
          </span>
        ))}
        {result.shown === null ? null : (
          <span className='block pl-7 text-table text-ink-3'>
            {result.shown.valueText === null ? (
              result.shown.rest
            ) : (
              <>
                eatbid 값{' '}
                <span className='font-semibold text-brand-strong tabular-nums'>
                  {result.shown.valueText}
                </span>
                {result.shown.rest}
              </>
            )}
          </span>
        )}
      </button>
    </li>
  );
}

export function MyResultsRail({
  view,
  highlight
}: {
  readonly view: MyResultsView;
  readonly highlight: PairedHighlight;
}) {
  return (
    <section
      aria-labelledby='my-results-title'
      data-slot='my-results'
      className='grid min-w-0 grid-cols-1 gap-2 rounded-panel bg-panel p-panel shadow-panel'
    >
      <h2 id='my-results-title' className='text-label font-bold text-ink-1'>
        내 결과
      </h2>
      {view.results.length === 0 ? (
        <p className='text-table text-ink-3'>이 공고에 넣은 사업장이 없어요</p>
      ) : null}
      <ul className='grid min-w-0 grid-cols-1'>
        {view.results.map((result) => (
          <Result key={result.businessId} result={result} highlight={highlight} />
        ))}
      </ul>
      {view.notBid.length === 0 ? null : (
        <Collapsible>
          <CollapsibleTrigger className='group flex h-row w-full items-center justify-between rounded-row px-2 text-label font-semibold text-ink-1 hover:bg-press focus-visible:outline-2 focus-visible:outline-brand'>
            안 넣음 {formatCount(view.notBid.length, '곳')}
            <Icons.chevronDown
              aria-hidden
              className='size-4 text-ink-3 transition-transform group-data-panel-open:rotate-180'
            />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className='grid gap-1 px-2 pb-1 text-table text-ink-2'>
              {view.notBid.map((business) => (
                <li key={business.businessId}>{business.name}</li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}
      <Link
        href='/today'
        className='w-fit rounded-chip px-2 text-table font-semibold text-brand-strong hover:underline'
      >
        결과에서 보기
      </Link>
    </section>
  );
}
