/**
 * @module 책임: 지역 낙찰 값 판 — 답 숫자(낙찰 값 가운데 · 하한선보다), 그림 띠(조건 단추·보기 분절 ‖ 크게 보기), 첫 그림 낙찰 값 분포 막대
 * (0~+0.3%p, core9)와 점 그림 보기 — 을 조건 하나로 묶어 그린다. 표본이 50건 아래면 그림 대신 공고 표다.
 */
'use client';

import type { AreaDistributionV1Response } from '@eatbid/contracts/api/v1/analysis';
import { customerStateCopy } from '@eatbid/state-words';
import { type ReactNode, useState } from 'react';


import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import type { AnalysisPeriod } from '@/shared/lib/analysis-search';
import { AnswerNumber, type AnswerNumberView } from '@/shared/ui/answer-number';
import { Card } from '@/shared/ui/card';
import { ClearChartExpand } from '@/shared/ui/plot/chart-expand';
import { PlotBand } from '@/shared/ui/plot/plot-band';
import type { PlotLegendRow } from '@/shared/ui/plot/plot-legend-layout';

import { useAreaBusiness } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_hooks/use-area-business';
import { AREA_EXPAND_KEEP } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/area-search';
import type { RecordView } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-mine';
import { useNationalHaze, type NationalHazeState } from '../hooks/use-national-haze';
import { overTopCount, topPp } from '../utils/award-dots';
import type { ConditionsView } from '../utils/present-conditions';
import type { AwardsView } from '../utils/present-awards';
import { AreaBars, type ChartShape, ShapeSegmented } from './area-bars';
import { AreaConditions } from './area-conditions';
import { AwardExpand } from './award-expand';
import { AwardPlot } from './award-plot';
import { FewAwardsTable } from './few-awards-table';

function nationalLegend(state: NationalHazeState, toggle: PlotLegendRow['toggle']): PlotLegendRow {
  return {
    id: 'national',
    swatch: 'haze',
    name: '전국 낙찰',
    // 끄거나 처음 읽는 중이면 값을 비우고, 못 읽었으면 모르는 값(`–`)이다.
    value:
      state.kind === 'ready' ? formatCount(state.sampleCount) : state.kind === 'failed' ? '–' : '',
    toggle
  };
}

export function DistributionPanel({
  title,
  period,
  answer,
  answerSample,
  conditions,
  awards,
  bars,
  record,
  businessIds
}: {
  readonly title: string;
  readonly period: AnalysisPeriod;
  readonly answer: AnswerNumberView;
  readonly answerSample: string | null;
  readonly conditions: ConditionsView;
  readonly awards: AwardsView;
  /** 분포 막대의 서버 구간이다. 없으면 점 그림만 둔다. */
  readonly bars: AreaDistributionV1Response | null;
  readonly record: RecordView;
  readonly businessIds: readonly string[];
}) {
  const { businessId } = useAreaBusiness(businessIds);
  const [showAwards, setShowAwards] = useState(true);
  const [showMine, setShowMine] = useState(true);
  const [hazeOn, setHazeOn] = useState(false);
  // 첫 그림은 분포 막대다(core9). 점 그림은 공고 하나하나를 날짜와 함께 보고 싶을 때 고른다.
  const [shape, setShape] = useState<ChartShape>('bars');
  const shown: ChartShape = bars === null ? 'dots' : shape;
  const haze = useNationalHaze(period, hazeOn && awards.kind === 'dots' && shown === 'dots');
  const bids =
    record.kind === 'rows'
      ? record.bids.filter((bid) => businessId === null || bid.businessId === businessId)
      : [];
  return (
    <Card variant='kit' className='gap-3 p-5'>
      <div className='grid gap-0.5'>
        <h3
          id='area-awards-title'
          tabIndex={-1}
          className='text-table font-medium text-ink-3 outline-none'
        >
          낙찰 값 가운데 · 하한선보다
          {answerSample === null ? null : (
            <b className='font-semibold text-ink-1'> · {answerSample}</b>
          )}
        </h3>
        <AnswerNumber value={answer} />
      </div>
      {awards.kind !== 'dots' ? (
        <>
          {/* 그림이 빠진 자리에서는 주소의 크게 보기 열림을 지운다 — 조건을 바꿔 그림이 빠져도 다음에 저절로 열리지 않게. */}
          <ClearChartExpand keep={AREA_EXPAND_KEEP} focusId='area-awards-title' />
          <PlotBand>
            <AreaConditions view={conditions} />
          </PlotBand>
          {awards.kind === 'unread' ? (
            <p className='text-table text-ink-3'>
              {customerStateCopy('cell.read-failed', { subject: '그림' }).title}
            </p>
          ) : (
            <FewAwardsTable rows={awards.rows} />
          )}
        </>
      ) : shown === 'bars' && bars !== null ? (
        <AreaBars
          response={bars}
          medianPp={awards.medianPp}
          bids={bids}
          conditions={conditions}
          shapes={<ShapeSegmented value={shown} onChange={setShape} />}
          showMine={showMine}
          setShowMine={setShowMine}
        />
      ) : (
        <Plot
          shapes={bars === null ? null : <ShapeSegmented value={shown} onChange={setShape} />}
          title={title}
          period={period}
          awards={awards}
          bids={bids}
          conditions={conditions}
          toggles={{ showAwards, setShowAwards, showMine, setShowMine, hazeOn, setHazeOn }}
          haze={haze}
        />
      )}
    </Card>
  );
}

function Plot({
  shapes,
  title,
  period,
  awards,
  bids,
  conditions,
  toggles,
  haze
}: {
  readonly shapes: ReactNode;
  readonly title: string;
  readonly period: AnalysisPeriod;
  readonly awards: Extract<AwardsView, { kind: 'dots' }>;
  readonly bids: Extract<RecordView, { kind: 'rows' }>['bids'];
  readonly conditions: ConditionsView;
  readonly toggles: {
    readonly showAwards: boolean;
    readonly setShowAwards: (next: boolean) => void;
    readonly showMine: boolean;
    readonly setShowMine: (next: boolean) => void;
    readonly hazeOn: boolean;
    readonly setHazeOn: (next: boolean) => void;
  };
  readonly haze: NationalHazeState;
}) {
  const mine = toggles.showMine ? bids : [];
  // 세로 위 끝은 그리는 지역 점(낙찰 값·내 점)이 다 드는 칸이다. 전국 옅은 점은 넣지 않는다 — 바탕이 축을 끌면 지역 점이 납작해진다.
  const top = topPp([
    ...awards.awards.map((award) => award.gapPp),
    ...mine.map((bid) => bid.gapPp)
  ]);
  const { from, to, ticks } = awards.axis;
  const legend: PlotLegendRow[] = [
    {
      id: 'award',
      swatch: 'dot',
      name: '낙찰 값',
      value: formatCount(awards.awards.length),
      toggle: { pressed: toggles.showAwards, onPressedChange: toggles.setShowAwards }
    },
    ...(bids.length === 0
      ? []
      : [
          {
            id: 'mine',
            swatch: 'mine' as const,
            name: '내 값',
            value: formatCount(bids.length),
            toggle: { pressed: toggles.showMine, onPressedChange: toggles.setShowMine }
          }
        ]),
    ...(awards.medianPp === null
      ? []
      : [
          {
            id: 'median',
            swatch: 'dash' as const,
            name: '가운데',
            value: formatPercentPointDelta(awards.medianPp)
          }
        ]),
    nationalLegend(haze, { pressed: toggles.hazeOn, onPressedChange: toggles.setHazeOn })
  ];
  const plot = {
    awards: awards.awards,
    mine,
    from,
    to,
    ticks,
    top,
    medianPp: awards.medianPp,
    showAwards: toggles.showAwards,
    label: `${title}의 지난 낙찰 값을 하한선과 견준 점 그림`,
    legend,
    overCount: overTopCount(awards.awards, { from, to, top })
  };
  return (
    <>
      {/* 띠: 조건 ‖ 끝에 크게 보기(§9.6). 조건 단추는 회색이다 — 차트 판에 파랑은 내 점뿐이다. */}
      <PlotBand
        end={
          <AwardExpand
            title={`${title}의 지난 낙찰 값`}
            period={period}
            plot={plot}
            nationalLegend={nationalLegend}
          />
        }
      >
        {/* 조건 단추는 좁은 띠에서도 접지 않는다 — 칩 글(`지난 12달`)이 짧고, `⋯`로 접으면 무엇을 고르는 단추인지 안 보인다. */}
        <AreaConditions view={conditions} />
        {shapes}
      </PlotBand>
      {plot.overCount === 0 ? null : (
        <p className='sr-only'>{`하한선보다 ${formatPercentPointDelta(top.toFixed(3)).replace(/^\+/, '')} 넘게 낙찰된 공고 ${formatCount(plot.overCount)}은 그림 위 끝 밖이라 그리지 않았어요.`}</p>
      )}
      <div className='grid min-w-0 grid-cols-1'>
        <AwardPlot {...plot} haze={haze.kind === 'ready' && toggles.hazeOn ? haze.points : null} />
      </div>
    </>
  );
}
