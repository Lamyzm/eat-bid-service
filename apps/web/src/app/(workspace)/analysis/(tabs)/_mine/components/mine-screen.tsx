/**
 * @module 책임: 내 지역 탭을 화면 상태(준비·사업장 없음·지역 없음·권한 없음)마다 조립한다 — 머리 줄(탭·사업장·기간), 지역 레일, 고른 지역
 * 판 두 덩이. 칸의 자리는 판 꼴 CSS(`mine-screen.css`)가 틀 폭으로 정한다.
 */
import { customerStateCopy } from '@eatbid/state-words';

import { ANALYSIS_PERIOD_LABEL } from '@/shared/lib/analysis-search';
import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';
import { ClearChartExpand } from '@/shared/ui/plot/chart-expand';

import { AnalysisHead } from '@/app/(workspace)/analysis/(tabs)/_components/analysis-head';
import { PeriodFilter } from '@/app/(workspace)/analysis/(tabs)/_components/period-filter';
import type { MineView } from '@/app/(workspace)/analysis/(tabs)/load-my-areas';
import { AREA_CHART_EXPAND_KEEP } from '../utils/chart-expand-keep';
import { AreaActivityPanel } from './area-activity-panel';
import { AreaAnswerPanel } from './area-answer-panel';
import { AreaRail } from './area-rail';
import { BusinessTool } from './business-tool';
import './mine-screen.css';

export function MineScreen({ view }: { readonly view: MineView }) {
  if (view.kind !== 'ready') return <MineState kind={view.kind} />;
  const periodLabel = ANALYSIS_PERIOD_LABEL[view.period];
  return (
    <>
      <AnalysisHead
        current='mine'
        tools={
          <>
            {/* 사업장이 한 곳이면 고를 것이 없어 칸을 두지 않는다. */}
            {view.businesses.length > 1 ? (
              <BusinessTool businesses={view.businesses} current={view.businessId} />
            ) : null}
            {view.periodCounts.length === 0 ? null : (
              <PeriodFilter current={view.period} counts={view.periodCounts} unit='공고' />
            )}
          </>
        }
      />
      <div className='mine-frame'>
        <div className='mine-board'>
          <AreaRail
            list={view.list}
            period={view.period}
            periodLabel={periodLabel}
            businessId={view.businessId}
          />
          {'kind' in view.pane ? (
            <div className='mine-a'>
              {/* 판 안에서 기간을 바꿔 지역 숫자를 못 읽으면 그림과 판이 함께 빠진다. 주소의 크게 보기 열림도 지운다. */}
              <ClearChartExpand keep={AREA_CHART_EXPAND_KEEP} />
              <ReadFailure subject='이 지역 숫자' />
            </div>
          ) : (
            <>
              <AreaAnswerPanel pane={view.pane} />
              <AreaActivityPanel pane={view.pane} periodLabel={periodLabel} />
            </>
          )}
        </div>
      </div>
    </>
  );
}

function MineState({ kind }: { readonly kind: Exclude<MineView['kind'], 'ready'> }) {
  return (
    <>
      <AnalysisHead current='mine' />
      {/* 판 안에서 기간을 바꿔 이 갈래로 오면(권한·지역이 사라짐) 그림과 판이 함께 빠진다. 크게 보기를 닫힘 경로로 보낸다. */}
      <ClearChartExpand keep={AREA_CHART_EXPAND_KEEP} />
      {kind === 'no-business' ? (
        <NoBusinessNotice />
      ) : (
        // 지역이 없다는 것은 사업장마다 넣을 지역이 아직 정해지지 않았다는 뜻이다. 넣을 공고 화면이 같은 사실을 사업장 줄로 말한다.
        <EmptyState
          title={
            customerStateCopy(kind === 'forbidden' ? 'block.forbidden' : 'block.empty.area-search')
              .title
          }
        />
      )}
    </>
  );
}
