/** @module 책임: 시도를 고르는 큰 지도와 그 위의 이름표(시도 이름과 건수)를 그린다. 이름표가 작은 시도의 도형을 가리므로 이름표를 눌러도 그 시도가 골라진다. */
'use client';

import { useState, type CSSProperties } from 'react';

import { SidoMap } from '@/entities/sido-map/components/sido-map';
import { formatCount, groupDigits } from '@/shared/lib/number-format';

import type { SidoView } from '../utils/present-area-full';
import { labelSpots } from '../utils/label-spots';
import { MAP_FRAME } from '../utils/sido-spots';
import './area-map.css';

const FRAME_STYLE = {
  aspectRatio: MAP_FRAME.aspectRatio,
  '--canvas-width': MAP_FRAME.canvasWidth,
  '--canvas-left': MAP_FRAME.canvasLeft
} as CSSProperties;

export function AreaMap({
  sidos,
  look,
  onLook
}: {
  readonly sidos: readonly SidoView[];
  /** 옆 판에 시군구가 보이는 시도다. */
  readonly look: string | null;
  readonly onLook: (sidoCode: string) => void;
}) {
  const [focused, setFocused] = useState<string | null>(null);
  return (
    <div data-slot='area-map'>
      <div data-slot='area-map-frame' style={FRAME_STYLE}>
        <SidoMap
          label='시도 고르기'
          selected={look}
          onSelect={onLook}
          onKeyboardFocus={setFocused}
          items={sidos.map(({ code, name, count, shapeKeys, opacity, lit }) => ({
            id: code,
            shapeKeys,
            className: 'fill-tile-mark',
            fillOpacity: opacity,
            label: `${name} ${formatCount(count)}${lit ? ', 고른 지역 있음' : ''}`
          }))}
        />
        {/* 이름과 건수는 지도 단추가 이미 말한다. 이름표를 누르는 것은 마우스와 손가락의 지름길이다. */}
        <div aria-hidden data-slot='area-map-labels'>
          {labelSpots(sidos).map(({ left, top, sidos: stacked }) => (
            <div
              key={stacked[0]?.code}
              data-slot='area-map-spot'
              style={{ left: `${left}%`, top: `${top}%` }}
            >
              {stacked.map(({ code, name, count, lit }) => (
                <span
                  key={code}
                  role='presentation'
                  data-look={code === look || undefined}
                  data-lit={lit || undefined}
                  data-focused={code === focused || undefined}
                  onClick={() => onLook(code)}
                >
                  {name}
                  <b>{groupDigits(count)}</b>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
