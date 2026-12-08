/**
 * @module 책임: 심화 분석 화면의 상태(분석·넣은 공고 없음·사업장 없음·원본 업체에 이어진 사업장 없음·조회 실패)를 하나씩 그린다. 분석은
 * 달별 투찰률 판을 첫 화면에 두고 그 아래 업체 표, 낙찰 값 분포, 접힌 하한선 분포와 도움말을 둔다.
 */
import Link from 'next/link';

import { formatCount } from '@/shared/lib/number-format';
import { EmptyState } from '@/shared/ui/empty-state';

import { BoardPanel } from '../_board/components/board-panel';
import { FirmTable } from '../_firms/components/firm-table';
import { SpreadPanel } from '../_spread/components/spread-panel';
import type { AnalysisView } from '../load-analysis-page';
import { AnalysisFrame } from './analysis-frame';
import { AnalysisHelp } from './analysis-help';
import { AnalysisPickerBar, PickGroup } from './analysis-pickers';

const linkClass = 'text-body font-bold text-brand-strong hover:underline';

export function AnalysisScreen({ view }: { readonly view: AnalysisView }) {
  if (view.kind === 'ready')
    return (
      <AnalysisFrame
        aside={
          <div className='flex flex-wrap items-center justify-end gap-x-4 gap-y-2'>
            <span>{view.todayText}</span>
            <AnalysisPickerBar pickers={view.pickers} />
          </div>
        }
      >
        <BoardPanel
          title={view.areaName}
          rangeText={view.rangeText}
          head={view.head}
          chart={view.chart}
          tools={
            view.pickers.businesses.length > 1 ? (
              <PickGroup label='사업장' options={view.pickers.businesses} />
            ) : null
          }
        />
        <FirmTable areaName={view.areaName} rangeText={view.rangeText} rows={view.firms} />
        <SpreadPanel
          id='analysis-winning'
          title='낙찰 값 분포'
          detail={`${view.rangeText} · 낙찰 ${formatCount(view.winning.total)}`}
          spread={view.winning}
          folded={false}
        />
        <SpreadPanel
          id='analysis-floor'
          title='하한선 분포'
          detail={`${view.rangeText} · 공고 ${formatCount(view.floor.total)}`}
          spread={view.floor}
          folded
        />
        <AnalysisHelp />
      </AnalysisFrame>
    );
  if (view.kind === 'no-area')
    return (
      <AnalysisFrame aside={<AnalysisPickerBar pickers={view.pickers} />}>
        <PickGroup label='사업장' options={view.pickers.businesses} />
        <EmptyState title='이 기간에 넣은 공고가 없어요.' />
      </AnalysisFrame>
    );
  if (view.kind === 'no-business')
    return (
      <AnalysisFrame>
        <EmptyState
          title='등록한 사업장이 없어요.'
          action={
            <Link href='/setup' className={linkClass}>
              사업장 등록하기
            </Link>
          }
        />
      </AnalysisFrame>
    );
  if (view.kind === 'unlinked')
    return (
      <AnalysisFrame>
        <EmptyState title='등록한 사업장의 eaT 투찰 기록을 아직 찾지 못했어요.' />
      </AnalysisFrame>
    );
  return (
    <AnalysisFrame>
      <EmptyState title='심화 분석을 불러오지 못했어요.' />
    </AnalysisFrame>
  );
}
