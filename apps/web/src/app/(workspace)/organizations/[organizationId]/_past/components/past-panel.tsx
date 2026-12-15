/**
 * @module 책임: 지난 공고 판 — 답 숫자(낙찰 값 가운데 · 하한선보다), 조건 칩, 켜고 끄는 범례(낙찰 값·고른 사업장의 넣은 자리), 위 끝 밖
 * 건수, 점 그림 — 을 조건 하나로 묶어 그린다. 조건에 맞는 공고가 없으면 조건을 푸는 단추 한 덩이다.
 */
'use client';

import { useState } from 'react';

import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import { AnswerNumber } from '@/shared/ui/answer-number';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { Toggle } from '@/shared/ui/toggle';

import { usePickedBusiness } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-picked-business';
import { plotNumber } from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import type {
  PastView,
  SchoolBusiness
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { usePastConditions } from '../hooks/use-past-conditions';
import { awardedRows, filterPast, medianGap } from '../utils/filter-past';
import { pastTopPp } from '../utils/past-plot';
import { PastConditionsChip } from './past-conditions';
import { PastPlot } from './past-plot';

function Swatch({ kind }: { readonly kind: 'award' | 'own' | 'median' }) {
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
        <circle cx={5} cy={5} r={3.5} className='fill-panel stroke-ink-2' strokeWidth={2} />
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
  const { conditions, clear } = usePastConditions(view);
  const changed = conditions.period !== '12m' || conditions.rate !== (view.rates[0]?.value ?? null);
  const { picked } = usePickedBusiness(businesses);
  const [showAwards, setShowAwards] = useState(true);
  const [showOwn, setShowOwn] = useState(true);
  const rows = filterPast(view, conditions);
  const awarded = awardedRows(rows);
  const median = medianGap(rows);
  const top = pastTopPp(awarded.flatMap((row) => (row.gapPp === null ? [] : [row.gapPp])));
  const topText = `+${top.toFixed(1)}%p`;
  const over = awarded.filter((row) => plotNumber(row.gapPp ?? '0') > top).length;
  const entered =
    picked === null ? 0 : rows.filter((row) => row.own[picked.businessId] !== undefined).length;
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
            <div className='grid gap-1'>
              <p className='text-table text-ink-3'>
                낙찰 값 가운데 · 하한선보다 ·{' '}
                <b className='font-semibold text-ink-1'>낙찰 공고 {formatCount(awarded.length)}</b>
              </p>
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
                {picked.name} 넣은 자리
              </Toggle>
            )}
            <span className='inline-flex items-center gap-1.5'>
              <Swatch kind='median' />
              낙찰 값 가운데
            </span>
          </div>
          <p className='text-table text-ink-3'>
            {over === 0 ? `${topText} 넘는 공고 없음` : `${topText} 넘는 공고 ${formatCount(over)}`}
          </p>
          <PastPlot
            rows={awarded}
            from={conditions.period === '6m' ? view.axis.from6m : view.axis.from12m}
            to={view.axis.to}
            ticks={view.axis.ticks}
            top={top}
            medianPp={median}
            showAwards={showAwards}
            business={showOwn && picked !== null ? picked : null}
            label={`${schoolName} 지난 낙찰 값을 하한선과 견준 점 그림`}
          />
        </>
      )}
    </section>
  );
}
