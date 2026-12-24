/** @module 책임: 펼친 지역 낙찰률에서 고른 조건과 보기, 고른 달을 든다. */
'use client';

import { useCallback, useState } from 'react';

import type { RegionCondition } from '../utils/condition';

export type RegionChart = 'spread' | 'mean' | 'box';

export interface RegionPicks {
  readonly condition: RegionCondition;
  readonly change: (next: Partial<RegionCondition>) => void;
  readonly chart: RegionChart;
  readonly showChart: (chart: RegionChart) => void;
}

export function useRegionView(first: RegionCondition): RegionPicks {
  const [condition, setCondition] = useState(first);
  const [chart, showChart] = useState<RegionChart>('spread');
  const change = useCallback(
    (next: Partial<RegionCondition>) => setCondition((before) => ({ ...before, ...next })),
    []
  );
  return { condition, change, chart, showChart };
}
