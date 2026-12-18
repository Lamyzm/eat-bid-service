/**
 * @module 책임: 지역 낙찰 값 판의 첫 그림 — 낙찰 값 분포 막대(0~+0.3%p, core9)와 축 아래 내 사업장 점 줄 — 과 그림 보기 분절(분포 막대·점
 * 그림)을 그린다. 조건 단추는 판이 주고, 보기 상태는 판이 가진다.
 */
'use client';

import type { AreaDistributionV1Response } from '@eatbid/contracts/api/v1/analysis';
import { type ReactNode, useMemo } from 'react';

import { AreaDistribution } from '@/entities/area-distribution/components/area-distribution';
import { presentAreaDistribution } from '@/entities/area-distribution/utils/present-area-distribution';
import { PlotBand } from '@/shared/ui/plot/plot-band';
import { PlotSegmented } from '@/shared/ui/plot/plot-segmented';

import type { RecordView } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/present-mine';
import type { ConditionsView } from '../utils/present-conditions';
import { AreaConditions } from './area-conditions';

export type ChartShape = 'bars' | 'dots';

const SHAPE_OPTIONS = [
  { value: 'bars', label: '분포 막대' },
  { value: 'dots', label: '점 그림' }
] as const satisfies readonly { value: ChartShape; label: string }[];

export function ShapeSegmented({
  value,
  onChange
}: {
  readonly value: ChartShape;
  readonly onChange: (next: ChartShape) => void;
}) {
  return <PlotSegmented label='그림 보기' value={value} options={SHAPE_OPTIONS} onValueChange={onChange} />;
}

/** 분포 막대 보기다. 내 사업장이 넣은 자리는 축 아래 점 줄로 겹친다(내 지역 탭과 같은 그림). */
export function AreaBars({
  response,
  medianPp,
  bids,
  conditions,
  shapes,
  showMine,
  setShowMine
}: {
  readonly response: AreaDistributionV1Response;
  readonly medianPp: string | null;
  readonly bids: Extract<RecordView, { kind: 'rows' }>['bids'];
  readonly conditions: ConditionsView;
  readonly shapes: ReactNode;
  readonly showMine: boolean;
  readonly setShowMine: (next: boolean) => void;
}) {
  // 그림은 모델이 바뀔 때만 새로 그린다 — 렌더마다 새 객체를 만들면 ECharts가 매번 다시 그린다.
  const view = useMemo(
    () =>
      presentAreaDistribution({
        response,
        medianPp,
        marks: showMine
          ? bids.map((bid) => ({
              gapPp: bid.gapPp,
              businessName: bid.businessName,
              dateText: bid.dateText,
              won: bid.won
            }))
          : []
      }),
    [response, medianPp, bids, showMine]
  );
  const marks =
    bids.length === 0 ? null : { count: bids.length, pressed: showMine, onPressedChange: setShowMine };
  return (
    <>
      <PlotBand>
        <AreaConditions view={conditions} />
        {shapes}
      </PlotBand>
      {/* 판 안 그림은 시안 높이에 머문다(core9) — 눈금과 내 값 점 줄이 첫 화면에 든다. */}
      <AreaDistribution view={view} label='낙찰 값 분포' marks={marks} grow={false} />
    </>
  );
}

