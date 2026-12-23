/** @module 책임: 펼친 칸의 시도 지도 — 시도나 그 이름표를 누르거나 키보드로 고른다 — 를 그린다. */
'use client';

import { useState } from 'react';

import { SidoMap } from '@/entities/sido-map/components/sido-map';
import { formatCount } from '@/shared/lib/number-format';

import type { SidoCount } from '../utils/present-openings';
import { PICKED_FILL, REST_FILL, STEP_FILL } from '../utils/sido-fill';
import { SidoLabels } from './sido-labels';

export function SidoPicker({
  sidos,
  picked,
  onPick
}: {
  readonly sidos: readonly SidoCount[];
  readonly picked: string | null;
  readonly onPick: (sido: string) => void;
}) {
  const [focused, setFocused] = useState<string | null>(null);
  return (
    <div data-slot='openings-map-frame'>
      <SidoMap
        label='지역 고르기'
        selected={picked}
        onSelect={onPick}
        onKeyboardFocus={setFocused}
        restClassName={REST_FILL}
        items={sidos.map(({ id, name, count, shapeKeys, step }) => ({
          id,
          shapeKeys,
          className: id === picked ? PICKED_FILL : STEP_FILL[step],
          label: `${name} ${formatCount(count)}`
        }))}
      />
      <SidoLabels sidos={sidos} picked={picked} focused={focused} onPick={onPick} />
    </div>
  );
}
