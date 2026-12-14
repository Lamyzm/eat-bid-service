/**
 * @module 책임: 개찰 전 `지난 낙찰` 탭 몸통 — 답 숫자(낙찰 값 가운데 · 하한선), 조건 칩, 범례, 범위 밖 건수, 점 그림 — 을 조건 하나로 묶어 그린다.
 */
'use client';

import { useState } from 'react';

import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import { AnswerNumber } from '@/shared/ui/answer-number';

import { PastAwardsPlot } from '@/app/(workspace)/auctions/[auctionId]/_past/components/past-awards-plot';
import {
  filterPast,
  medianGap,
  pastCountText
} from '@/app/(workspace)/auctions/[auctionId]/_past/utils/filter-past';
import { pastTopPp } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-plot';
import type { PastAwardsView } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-view';
import { useAreaPoints } from '../hooks/use-area-points';
import { usePastConditions } from '../hooks/use-past-conditions';
import { PastAwardsConditions } from './past-awards-conditions';
import { PastAwardsLegend } from './past-awards-legend';

export function PastAwardsPanel({ view }: { readonly view: PastAwardsView }) {
  const { conditions } = usePastConditions();
  const [areaOn, setAreaOn] = useState(false);
  const rows = filterPast(view, conditions);
  const median = medianGap(rows);
  const area = useAreaPoints(view, conditions, areaOn);
  const top = pastTopPp(rows.map((row) => row.gapPp));
  const topText = `+${top.toFixed(1)}%p`;
  const over = rows.filter((row) => Number(row.gapPp) > top).length;
  return (
    <div className='grid gap-3 px-panel py-5'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div className='grid gap-1'>
          <p className='text-table text-ink-2'>낙찰 값 가운데 · 하한선 · {pastCountText(rows)}</p>
          <AnswerNumber
            value={
              median === null
                ? { kind: 'empty', reason: '조건에 맞는 지난 낙찰이 없어요' }
                : {
                    kind: 'value',
                    number: formatPercentPointDelta(median).slice(0, -2),
                    unit: '%p'
                  }
            }
          />
        </div>
        <PastAwardsConditions view={view} />
      </div>
      <PastAwardsLegend
        schoolName={view.schoolName}
        areaName={view.area?.name ?? null}
        areaOn={areaOn}
        onAreaChange={setAreaOn}
        area={area}
      />
      <p className='text-table text-ink-3'>
        {over === 0 ? `${topText} 넘는 공고 없음` : `${topText} 넘는 공고 ${formatCount(over)}`}
      </p>
      <PastAwardsPlot
        view={view}
        rows={rows}
        area={area.kind === 'points' ? area.dots : []}
        medianPp={median}
        label={`${view.schoolName} 지난 낙찰 값을 하한선과 견준 점 그림`}
      />
    </div>
  );
}
