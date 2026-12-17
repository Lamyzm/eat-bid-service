/**
 * @module 책임: 업체 상세 화면의 상태(업체 판·이용권 없음·첫 계산 전)를 하나씩 그린다. 업체 판은 큰 열(요약·달마다·넣은 값·넣은 공고·품목)과
 * 오른쪽 열(자주 넣은 학교·가져간 업체)을 판 틀에 놓는다. 없는 업체는 route가 `notFound()`로 보낸다.
 */
import { EmptyState } from '@/shared/ui/empty-state';

import { FirmBidsTable } from '../_bids/components/firm-bids-table';
import { FirmItems } from '../_items/components/firm-items';
import { FirmMonthBars } from '../_months/components/firm-month-bars';
import { FrequentSchools } from '../_rail/components/frequent-schools';
import { TakenByFirms } from '../_rail/components/taken-by-firms';
import { FirmSummaryPanel } from '../_summary/components/firm-summary-panel';
import { FirmValuePlot } from '../_values/components/firm-value-plot';
import type { FirmBoard } from '../_utils/firm-view';
import type { FirmView } from '../load-firm';
import { FirmsFrame, FirmsTitle } from '@/app/(workspace)/firms/_components/firms-frame';
import { FirmHeading } from './firm-heading';
import './firm-screen.css';

function Board({ board }: { readonly board: FirmBoard }) {
  return (
    <div className='firm-frame'>
      <div className='firm-board' data-slot='firm-board'>
        <div className='firm-main'>
          <FirmSummaryPanel scope={board.scope} summary={board.summary} />
          <FirmMonthBars view={board.months} />
          <FirmValuePlot view={board.values} firmName={board.heading.name} today={board.today} />
          <FirmBidsTable view={board.bids} />
          <FirmItems view={board.items} />
          <p className='text-table text-ink-3'>{board.sourceText}</p>
        </div>
        <aside className='firm-rail' aria-label='이 업체 정보'>
          <FrequentSchools lines={board.schools} />
          <TakenByFirms lines={board.winners} />
        </aside>
      </div>
    </div>
  );
}

export function FirmScreen({ view }: { readonly view: Exclude<FirmView, { kind: 'not-found' }> }) {
  switch (view.kind) {
    case 'ready':
      return (
        <FirmsFrame width='panels' slot='firm-screen' heading={<FirmHeading view={view.heading} />}>
          <Board board={view} />
        </FirmsFrame>
      );
    case 'no-pass':
      return (
        <FirmsFrame width='panels' slot='firm-screen' heading={<FirmsTitle>업체</FirmsTitle>}>
          <EmptyState
            title='다른 업체 조회는 이용권이 있어야 해요'
            description='이용권이 있으면 다른 업체가 넣은 공고를 볼 수 있어요.'
          />
        </FirmsFrame>
      );
    case 'not-yet':
      return (
        <FirmsFrame
          width='panels'
          slot='firm-screen'
          heading={<FirmsTitle>{view.name}</FirmsTitle>}
        >
          <EmptyState
            title='아직 계산 전이에요'
            description='매일 밤 계산이 끝나면 이 업체가 넣은 공고가 보여요.'
          />
        </FirmsFrame>
      );
  }
}
