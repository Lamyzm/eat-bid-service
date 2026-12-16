/**
 * @module 책임: 지난 공고 판 — 답 숫자(낙찰 값 가운데 · 하한선보다), 조건 칩, 켜고 끄는 범례(낙찰 값·고른 사업장의 넣은 자리), 위 끝 밖
 * 건수, 점 그림 — 을 조건 하나로 묶어 그린다. 조건에 맞는 공고가 없으면 조건을 푸는 단추 한 덩이다.
 */
'use client';

import { useQueryState } from 'nuqs';
import { useState } from 'react';

import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { Toggle } from '@/shared/ui/toggle';

import { usePickedBusiness } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-picked-business';
import { plotNumber } from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import {
  type PastPlotView,
  schoolSearchParsers
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';
import type {
  PastView,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { usePastConditions } from '../hooks/use-past-conditions';
import { awardedRows, filterPast, medianGap } from '../utils/filter-past';
import { pastTopPp } from '../utils/past-plot';
import { PastConditionsChip } from './past-conditions';
import { PastPlot } from './past-plot';

function Swatch({ kind }: { readonly kind: 'award' | 'own' | 'median' | 'pair' }) {
  if (kind === 'pair')
    return (
      <svg viewBox='0 0 6 12' className='h-3 w-1.5' aria-hidden='true'>
        <path d='M3 0v12' className='stroke-ink-3' strokeWidth={1.5} />
      </svg>
    );
  if (kind === 'median')
    return (
      <svg viewBox='0 0 16 6' className='h-1.5 w-4' aria-hidden='true'>
        <path d='M0 3h16' className='stroke-ink-1' strokeWidth={1.5} strokeDasharray='4 4' />
      </svg>
    );
  return (
    <svg viewBox='0 0 10 10' className='size-2.5' aria-hidden='true'>
      {kind === 'award' ? (
        <circle cx={5} cy={5} r={4} className='fill-ink-1' />
      ) : (
        <circle cx={5} cy={5} r={4.5} className='fill-brand' />
      )}
    </svg>
  );
}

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
  const rows = filterPast(view, conditions);
  const awarded = awardedRows(rows);
  const median = medianGap(rows);
  const entered =
    picked === null ? 0 : rows.filter((row) => row.own[picked.businessId] !== undefined).length;
  // 차이 보기는 고른 사업장이 넣은 공고가 있을 때만 고를 수 있다. 주소에 `gap`이 남아도 넣은 공고가 없으면 공고별 점으로 그린다.
  const tabbed = picked !== null && entered > 0;
  const gapView = plot === 'gap' && tabbed;
  const ownGaps =
    gapView && picked !== null
      ? awarded.flatMap((row) => {
          const gap = row.own[picked.businessId]?.gapPp;
          return gap === null || gap === undefined ? [] : [gap];
        })
      : [];
  const top = pastTopPp([
    ...awarded.flatMap((row) => (row.gapPp === null ? [] : [row.gapPp])),
    ...ownGaps
  ]);
  const over = awarded.filter((row) => plotNumber(row.gapPp ?? '0') > top).length;
  const plotElement = (
    <PastPlot
      rows={awarded}
      from={conditions.period === '6m' ? view.axis.from6m : view.axis.from12m}
      to={view.axis.to}
      ticks={view.axis.ticks}
      top={top}
      medianPp={median}
      showAwards={showAwards}
      business={(showOwn || gapView) && picked !== null ? picked : null}
      view={gapView ? 'gap' : 'dots'}
      label={`${schoolName} 지난 낙찰 값을 하한선과 견준 점 그림`}
      overCount={over}
    />
  );
  return (
    <section
      aria-labelledby='school-past-title'
      data-slot='school-past'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='school-past-title' className='text-label font-bold text-ink-1'>
          지난 공고
        </h2>
        <span className='text-table text-ink-3'>낙찰 {formatCount(awarded.length)}</span>
      </div>
      {awarded.length === 0 ? (
        <div className='grid gap-3'>
          <div className='flex justify-end'>
            <PastConditionsChip view={view} />
          </div>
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
          <div className='flex flex-wrap items-end justify-between gap-3'>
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
            <PastConditionsChip view={view} />
          </div>
          <Tabs
            value={gapView ? 'gap' : 'dots'}
            onValueChange={(value: PastPlotView) => void setPlot(value)}
            // 한 칸짜리 줄이어야 그림이 판 폭을 따라 줄어든다 — 칸 폭이 내용(그림 폭)을 따르면 창을 줄여도 그림이 옛 폭을 붙든다.
            className='grid min-w-0 grid-cols-1 gap-3'
          >
            <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2'>
              {gapView ? (
                <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-table text-ink-2'>
                  <span className='inline-flex items-center gap-1.5'>
                    <Swatch kind='award' />
                    낙찰 값
                  </span>
                  <span className='inline-flex items-center gap-1.5'>
                    <Swatch kind='own' />
                    {picked?.name} 내 값
                  </span>
                  <span className='inline-flex items-center gap-1.5'>
                    <Swatch kind='pair' />내 값과 낙찰 값 차이
                  </span>
                  <span className='inline-flex items-center gap-1.5'>
                    <Swatch kind='median' />
                    낙찰 값 가운데
                  </span>
                </div>
              ) : (
                <div
                  role='group'
                  aria-label='그림에 보일 것'
                  className='flex flex-wrap items-center gap-x-4 gap-y-1 text-table text-ink-2'
                >
                  <Toggle variant='legend' pressed={showAwards} onPressedChange={setShowAwards}>
                    <Swatch kind='award' />
                    낙찰 값
                  </Toggle>
                  {picked === null || entered === 0 ? null : (
                    <Toggle variant='legend' pressed={showOwn} onPressedChange={setShowOwn}>
                      <Swatch kind='own' />
                      {picked.name} 내 값
                    </Toggle>
                  )}
                  <span className='inline-flex items-center gap-1.5'>
                    <Swatch kind='median' />
                    낙찰 값 가운데
                  </span>
                </div>
              )}
              {!tabbed ? null : (
                <TabsList variant='sm' aria-label='그림 보기'>
                  <TabsTrigger value='dots'>공고별 점</TabsTrigger>
                  <TabsTrigger value='gap'>내 값과 낙찰 값</TabsTrigger>
                </TabsList>
              )}
            </div>
            {over === 0 ? null : (
              <p className='sr-only'>{`하한선보다 ${top.toFixed(1)}%p 넘게 낙찰된 공고 ${formatCount(over)}은 그림 위 끝 밖이라 그리지 않았어요.`}</p>
            )}
            {tabbed ? (
              <TabsContent value={gapView ? 'gap' : 'dots'} className='min-w-0'>
                {plotElement}
              </TabsContent>
            ) : (
              plotElement
            )}
          </Tabs>
        </>
      )}
    </section>
  );
}
