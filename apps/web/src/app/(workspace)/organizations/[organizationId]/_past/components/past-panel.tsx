/**
 * @module 책임: 지난 공고 판 — 답 숫자(낙찰 값 가운데 · 하한선보다), 그림 띠(보기 분절 단추·조건 단추, 좁으면 조건은 `⋯` 판), 그림 위 범례(낙찰 값·고른
 * 사업장의 내 값·전국 낙찰 켜고 끄기), 위 끝 밖 건수, 점 그림, 띠 끝 크게 보기 — 을 조건 하나로 묶어 그린다. 조건에 맞는 공고가 없으면 조건을 푸는 단추 한 덩이다.
 */
'use client';

import { useQueryState } from 'nuqs';
import { useState } from 'react';

import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ClearChartExpand } from '@/shared/ui/plot/chart-expand';
import { PlotBand } from '@/shared/ui/plot/plot-band';
import type { PlotLegendRow } from '@/shared/ui/plot/plot-legend-layout';
import { PlotSegmented } from '@/shared/ui/plot/plot-segmented';

import { usePickedBusiness } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-picked-business';
import { plotNumber } from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import {
  PAST_EXPAND_KEEP,
  schoolSearchParsers
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import type {
  PastRow,
  PastView,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { useNationalLayer } from '../hooks/use-national-layer';
import { usePastConditions } from '../hooks/use-past-conditions';
import { awardedRows, filterPast, medianGap, conditionsText } from '../utils/filter-past';
import { enteredRows, pastLegendEntries } from '../utils/past-legend';
import { schoolTopPp } from '../utils/past-plot';
import { PastConditionsBody, PastConditionsChip } from './past-conditions';
import { PastExpand } from './past-expand';
import { PastPlot } from './past-plot';

export function PastPanel({
  view,
  businesses,
  schoolName
}: {
  readonly view: PastView;
  readonly businesses: readonly SchoolBusiness[];
  readonly schoolName: string;
}) {
  const { conditions, changed, clear } = usePastConditions(view);
  const { picked } = usePickedBusiness(businesses);
  // 보기는 화면 안에서만 바뀌어 서버를 다시 읽지 않는다. 뒤로 가기가 탭마다 쌓이지 않게 바꿔 끼운다.
  const [plot, setPlot] = useQueryState(
    'plot',
    schoolSearchParsers.plot.withOptions({ shallow: true, history: 'replace' })
  );
  const [showAwards, setShowAwards] = useState(true);
  const [showOwn, setShowOwn] = useState(true);
  // 화면 안 그림의 전국 낙찰 옅은 점이다. 기본은 끔이라 첫 화면은 이 조회를 하지 않는다. 크게 보기 판은 따로 읽는다(기본 켬).
  const national = useNationalLayer(conditions.period, false);
  const rows = filterPast(view, conditions);
  const awarded = awardedRows(rows);
  const median = medianGap(rows);
  const businessId = picked?.businessId ?? null;
  // 차이 보기는 범례가 세는 공고(낙찰 값과 고른 사업장의 내 값을 둘 다 아는 공고)가 있을 때만 고를 수 있다 — 범례 `넣은 공고`의 수와
  // 같은 기준이다. 주소에 `gap`이 남아도 그런 공고가 없으면 공고별 점으로 그린다.
  const tabbed = enteredRows(awarded, businessId).length > 0;
  const gapView = plot === 'gap' && tabbed;
  // 내 점을 그리는 사업장이다. 범례에서 내 값을 껐으면 없다(차이 보기는 끄지 않는다).
  const shownBusiness = (showOwn || gapView) && picked !== null ? picked : null;
  // 세로 위 끝은 그리는 학교 점(낙찰 값·내 점)이 다 드는 칸이다. 전국 옅은 점은 넣지 않는다.
  const top = schoolTopPp(awarded, shownBusiness?.businessId ?? null);
  const over = awarded.filter((row) => plotNumber(row.gapPp ?? '0') > top).length;
  // 범례 건수는 그림에 선 공고에서 센다. 크게 보기 판에서 확대하면 보이는 기간 안의 공고만 다시 센다.
  const legendOf = (shown: readonly PastRow[], medianPp: string | null): readonly PlotLegendRow[] =>
    pastLegendEntries({
      view: gapView ? 'gap' : 'dots',
      awarded: shown,
      businessId,
      medianPp
    }).map((entry) =>
      // 켜고 끄는 계열은 공고별 점 보기의 낙찰 값·내 값 둘이라 범례 줄 자체가 단추다(§9.6). 차이 보기는 짝을 이뤄야 읽히므로 끄지 않는다.
      gapView || (entry.id !== 'award' && entry.id !== 'own')
        ? entry
        : {
            ...entry,
            toggle:
              entry.id === 'award'
                ? { pressed: showAwards, onPressedChange: setShowAwards }
                : { pressed: showOwn, onPressedChange: setShowOwn }
          }
    );
  const legend = legendOf(awarded, median);
  const conditionsChip = <PastConditionsChip view={view} />;
  const conditionsBody = <PastConditionsBody view={view} />;
  const moreLabel = `조건: ${conditionsText(view, conditions)}`;
  const from = conditions.period === '6m' ? view.axis.from6m : view.axis.from12m;
  const viewSegment = tabbed ? (
    <PlotSegmented
      label='그림 보기'
      value={gapView ? 'gap' : 'dots'}
      options={[
        { value: 'dots', label: '공고별 점' },
        { value: 'gap', label: '내 값과 낙찰 값' }
      ]}
      onValueChange={(next) => void setPlot(next)}
    />
  ) : null;
  // 화면 안 그림과 크게 보기 판이 같은 점·범례를 그린다. 판은 기간만 확대 범위로 바꾼다.
  const plotProps = {
    rows: awarded,
    ticks: view.axis.ticks,
    top,
    // 차이 보기는 낙찰 값 가운데 선을 그리지 않는다 — 차이 보기의 답은 공고마다의 차이다(부품판 #998).
    medianPp: gapView ? null : median,
    showAwards,
    business: shownBusiness,
    view: gapView ? ('gap' as const) : ('dots' as const),
    label: `${schoolName} 지난 낙찰 값을 하한선과 견준 점 그림`,
    overCount: over,
    legend
  };
  const plotElement = (
    <PastPlot
      {...plotProps}
      from={from}
      to={view.axis.to}
      legend={[...legend, national.legend]}
      haze={national.state.kind === 'ready' ? national.state.data.points : null}
    />
  );
  return (
    <section
      aria-labelledby='school-past-title'
      data-slot='school-past'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2
          id='school-past-title'
          tabIndex={-1}
          className='text-label font-bold text-ink-1 outline-none'
        >
          지난 공고
        </h2>
        <span className='text-table text-ink-3'>낙찰 {formatCount(awarded.length)}</span>
      </div>
      {awarded.length === 0 ? (
        <div className='grid gap-3'>
          {/* 판 안에서 조건을 바꿔 그림이 빠지면 판도 빠진다. 주소의 크게 보기 열림을 지워 다음에 저절로 열리지 않게 한다. */}
          <ClearChartExpand keep={PAST_EXPAND_KEEP} focusId='school-past-title' />
          <PlotBand more={conditionsChip} folded={conditionsBody} moreLabel={moreLabel} />
          {/* 조건을 바꾼 때만 푸는 단추를 둔다 — 기본 조건에서 누르면 아무것도 바뀌지 않는다. */}
          <EmptyState
            title='조건에 맞는 낙찰 공고가 없어요'
            action={
              changed ? (
                <Button variant='chip' onClick={clear}>
                  조건 풀기
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          {/* 낙찰 건수는 판 머리 오른쪽 `낙찰 N건` 하나만 둔다(사장님 지적 12-16: 두 번 나와 두꺼웠다). */}
          <div className='grid gap-0.5'>
            <p className='text-table text-ink-3'>낙찰 값 가운데 · 하한선보다</p>
            <AnswerNumber
              value={
                median === null
                  ? { kind: 'empty', reason: '조건에 맞는 낙찰 공고가 없어요' }
                  : {
                      kind: 'value',
                      number: formatPercentPointDelta(median).slice(0, -2),
                      unit: '%p'
                    }
              }
            />
          </div>
          {/* 띠: 왼쪽부터 보기 → 조건 ‖ 끝에 크게 보기(§9.6). 조건 단추는 회색이다 — 차트 판에 파랑은 내 점뿐이다. 좁은 띠에서는 조건이
              `⋯` 판으로 접힌다. 크게 보기 판의 띠도 같은 갈래를 쓴다. */}
          <PlotBand
            more={conditionsChip}
            folded={conditionsBody}
            moreLabel={moreLabel}
            end={
              <PastExpand
                schoolName={schoolName}
                period={conditions.period}
                from={from}
                to={view.axis.to}
                band={viewSegment}
                more={conditionsChip}
                folded={conditionsBody}
                moreLabel={moreLabel}
                plot={plotProps}
                legendOf={legendOf}
              />
            }
          >
            {viewSegment}
          </PlotBand>
          {over === 0 ? null : (
            <p className='sr-only'>{`하한선보다 ${top.toFixed(1)}%p 넘게 낙찰된 공고 ${formatCount(over)}은 그림 위 끝 밖이라 그리지 않았어요.`}</p>
          )}
          {/* 한 칸짜리 줄이어야 그림이 판 폭을 따라 줄어든다 — 칸 폭이 내용(그림 폭)을 따르면 창을 줄여도 그림이 옛 폭을 붙든다. */}
          <div className='grid min-w-0 grid-cols-1'>{plotElement}</div>
        </>
      )}
    </section>
  );
}
