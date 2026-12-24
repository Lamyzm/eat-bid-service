/** @module 책임: 심화 분석의 시도 지도다. 공용 지도에 사분위 칠 단계의 색을 입힌다. */
'use client';

import { SidoMap as SharedSidoMap } from '@/entities/sido-map/components/sido-map';

import type { MapStep } from '../_utils/map-steps';

export interface SidoShapeView {
  /** 시도 전체 코드의 code value id다. 고름 상태의 키다. */
  readonly id: string;
  readonly shapeKeys: readonly string[];
  readonly step: MapStep;
  /** 낭독 이름 `경남, 낙찰 공고 1,204건`이다. */
  readonly label: string;
}

const FILL: Record<MapStep, string> = {
  none: 'fill-press',
  'map-2': 'fill-map-2',
  'map-3': 'fill-map-3',
  'map-4': 'fill-map-4',
  'map-5': 'fill-map-5'
};

export function SidoMap({
  shapes,
  ...map
}: {
  readonly shapes: readonly SidoShapeView[];
  readonly selected: string | null;
  readonly onSelect: (id: string) => void;
  /** 지도 묶음 이름이다. */
  readonly label: string;
}) {
  return (
    <SharedSidoMap
      items={shapes.map(({ step, ...shape }) => ({ ...shape, className: FILL[step] }))}
      {...map}
    />
  );
}
