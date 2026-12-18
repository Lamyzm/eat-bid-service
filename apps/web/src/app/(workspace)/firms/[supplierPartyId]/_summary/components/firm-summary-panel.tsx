/**
 * @module 책임: 업체 상세 요약 판 — 보는 범위(기간 두 탭·낙찰 방식과 하한율 묶음 칩, 모두 주소를 바꾸는 링크), 넣은 공고 수(화면의 답 숫자)와
 * `그중 유찰 N건`, 요약 상자 셋(낙찰·낙찰 값·보통 참여, 둘째 큰 숫자), 근거 줄과 도움말 — 을 그린다(시안 core9 firm).
 */
import Link from 'next/link';

import { AnswerNumber } from '@/shared/ui/answer-number';

import type {
  FirmScopeView,
  FirmSummaryView,
  SummaryCellView
} from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';
import { ScopeChips } from './scope-chips';

function Cell({ cell }: { readonly cell: SummaryCellView }) {
  return (
    <div className='relative -ml-px grid content-start gap-0.5 px-4 py-3 before:absolute before:inset-y-4 before:left-0 before:w-px before:bg-line'>
      <dt className='text-table font-medium text-ink-3'>{cell.term}</dt>
      <dd className='min-w-0'>
        {cell.kind === 'number' ? (
          <AnswerNumber
            size='second'
            value={{ kind: 'value', number: cell.number, unit: cell.unit }}
          />
        ) : (
          <span className='text-label font-bold text-ink-1 tabular-nums'>{cell.text}</span>
        )}
      </dd>
    </div>
  );
}

export function FirmSummaryPanel({
  scope,
  summary
}: {
  readonly scope: FirmScopeView;
  readonly summary: FirmSummaryView;
}) {
  return (
    <section
      aria-labelledby='firm-summary-title'
      data-slot='firm-summary'
      className='grid min-w-0 grid-cols-1 content-start gap-4 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
        <ScopeChips label='기간' items={scope.periods} />
        <ScopeChips
          label='낙찰 방식과 하한율 묶음'
          items={scope.bundles}
          className='min-w-0 flex-1'
        />
      </div>
      {scope.widenedNote === null ? null : (
        <p className='text-table text-ink-3'>{scope.widenedNote}</p>
      )}
      <div className='grid gap-0.5'>
        <h2 id='firm-summary-title' className='text-label font-bold text-ink-1'>
          넣은 공고
        </h2>
        <AnswerNumber value={{ kind: 'value', number: summary.auctionNumber, unit: '건' }} />
        <p className='text-table text-ink-3 tabular-nums'>{summary.failedText}</p>
      </div>
      {/* 칸 사이 선은 왼쪽 선을 1px 당겨 줄 첫 칸의 선만 틀 밖으로 지운다(StatStrip과 같은 꼴, 칸 안 숫자만 24로 크다). */}
      <dl
        data-slot='firm-summary-cells'
        className='grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] overflow-hidden rounded-summary bg-surface'
      >
        {summary.cells.map((cell) => (
          <Cell key={cell.term} cell={cell} />
        ))}
      </dl>
      <div className='flex flex-wrap items-baseline gap-x-5 gap-y-1 text-table tabular-nums'>
        <dl className='flex flex-wrap items-baseline gap-x-5 gap-y-1'>
          {summary.basis.map((item) => (
            <div key={item.term} className='flex min-w-0 items-baseline gap-1.5'>
              <dt className='shrink-0 text-ink-3'>{item.term}</dt>
              <dd className='min-w-0 font-medium text-ink-1'>{item.detail}</dd>
            </div>
          ))}
        </dl>
        <Link
          href='/help'
          className='font-semibold text-brand-strong underline-offset-4 hover:underline focus-visible:underline'
        >
          도움말
        </Link>
      </div>
    </section>
  );
}
