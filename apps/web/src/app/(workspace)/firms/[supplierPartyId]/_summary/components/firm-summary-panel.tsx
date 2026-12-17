/**
 * @module 책임: 업체 상세 요약 판 — 보는 범위(기간 두 탭·낙찰 방식과 하한율 묶음 칩, 모두 주소를 바꾸는 링크), 넣은 공고 수(화면의 답 숫자), 요약
 * 넷(낙찰·낙찰 값·하한미달·보통 참여), 근거 한 줄 — 을 그린다.
 */
import { AnswerNumber } from '@/shared/ui/answer-number';
import { FactList } from '@/shared/ui/fact-list';
import { StatStrip } from '@/shared/ui/stat-strip';

import type {
  FirmScopeView,
  FirmSummaryView
} from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';
import { ScopeChips } from './scope-chips';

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
      <div className='grid gap-1'>
        <h2 id='firm-summary-title' className='text-label font-bold text-ink-1'>
          넣은 공고
        </h2>
        <AnswerNumber value={{ kind: 'value', number: summary.auctionNumber, unit: '건' }} />
      </div>
      <StatStrip items={summary.stats} />
      <FactList items={summary.basis} className='tabular-nums' />
    </section>
  );
}
