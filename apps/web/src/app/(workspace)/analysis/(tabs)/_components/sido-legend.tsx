/**
 * @module 책임: 지도 칠 단계의 범례(색 칸 + 그 단계 공고 수 범위)를 그린다.
 */
import { cn } from '@/shared/lib/cn';

import type { LegendStep, MapStep } from '../_utils/map-steps';

const SWATCH: Record<MapStep, string> = {
  none: 'bg-press',
  'map-2': 'bg-map-2',
  'map-3': 'bg-map-3',
  'map-4': 'bg-map-4',
  'map-5': 'bg-map-5'
};

export function SidoLegend({
  steps,
  label
}: {
  readonly steps: readonly LegendStep[];
  /** 범례 이름(`낙찰 공고 수`)이다. 낭독기가 칸 목록을 무엇의 범례로 읽을지 말한다. */
  readonly label: string;
}) {
  return (
    <ul
      aria-label={label}
      className='flex flex-wrap items-center gap-x-3 gap-y-1 text-table text-ink-2'
    >
      {steps.map((step) => (
        <li key={step.step} className='inline-flex items-center gap-1 tabular-nums'>
          <span
            aria-hidden
            className={cn('inline-block h-2.5 w-3.5 rounded-badge', SWATCH[step.step])}
          />
          {step.label}
        </li>
      ))}
    </ul>
  );
}
