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
  /** 이미 고른 시도를 다시 누르면 `null`이다. */
  readonly onPick: (sido: string | null) => void;
}) {
  const [focused, setFocused] = useState<string | null>(null);
  const press = (sido: string) => onPick(sido === picked ? null : sido);
  return (
    <div data-slot='openings-map-frame'>
      <SidoMap
        label='지역 고르기'
        selected={picked}
        onSelect={press}
        onKeyboardFocus={setFocused}
        restClassName={REST_FILL}
        items={sidos.map(({ id, name, count, shapeKeys, step }) => ({
          id,
          shapeKeys,
          className: id === picked ? PICKED_FILL : STEP_FILL[step],
          label: `${name} ${formatCount(count)}`
        }))}
      />
      <SidoLabels sidos={sidos} picked={picked} focused={focused} onPress={press} />
    </div>
  );
}
