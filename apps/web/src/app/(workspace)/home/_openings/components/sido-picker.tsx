/** @module 책임: 펼친 칸의 시도 지도 — 시도를 누르거나 키보드로 고르고, 이름과 건수를 지도 위에 붙인다 — 를 그린다. */
'use client';

import { SidoMap } from '@/entities/sido-map/components/sido-map';
import { formatCount } from '@/shared/lib/number-format';

import type { SidoCount } from '../utils/present-openings';
import { PICKED_FILL, REST_FILL, STEP_FILL } from '../utils/sido-fill';
import { sidoLabels } from '../utils/sido-labels';

export function SidoPicker({
  sidos,
  picked,
  onPick
}: {
  readonly sidos: readonly SidoCount[];
  readonly picked: string | null;
  readonly onPick: (sido: string) => void;
}) {
  return (
    <div data-slot='openings-map-frame'>
      <SidoMap
        label='지역 고르기'
        selected={picked}
        onSelect={onPick}
        restClassName={REST_FILL}
        items={sidos.map(({ id, name, count, shapeKeys, step }) => ({
          id,
          shapeKeys,
          className: id === picked ? PICKED_FILL : STEP_FILL[step],
          label: `${name} ${formatCount(count)}`
        }))}
      />
      {/* 이름과 건수는 지도 단추의 이름이 이미 말한다. */}
      <div aria-hidden data-slot='openings-map-labels'>
        {sidoLabels(sidos, picked).map(({ id, name, count, left, top, major, fits }) => (
          <span
            key={id}
            data-major={major || undefined}
            data-fits={fits.join(' ')}
            style={{ left: `${left}%`, top: `${top}%` }}
          >
            {name}
            <b>{count}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
