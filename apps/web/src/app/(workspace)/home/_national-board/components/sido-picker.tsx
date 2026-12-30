/** @module 책임: 펼친 판의 시도 지도와 `전국` 단추를 그린다. 시도나 그 이름표를 누르거나 키보드로 골라 옆 타일과 목록을 그 시도로 바꾼다. */
'use client';

import { useState } from 'react';

import { SidoMap } from '@/entities/sido-map/components/sido-map';
import { SidoShape } from '@/entities/sido-map/components/sido-shape';
import { drawableShapeKeys } from '@/entities/sido-map/utils/sido-shape-keys';

import type { NewsKind } from '../utils/news';
import type { SidoView } from '../utils/present-regions';
import type { RegionPick } from '../utils/region-pick';
import { MapHead, WholeButton } from './map-head';
import { SidoFrame, shapeFill } from './sido-frame';
import { SidoLabels } from './sido-labels';

export function SidoPicker({
  sidos,
  counted,
  pick: { look, scope },
  unknown,
  onNation,
  onSido
}: {
  readonly sidos: readonly SidoView[];
  /** 무엇을 센 건수인가다. */
  readonly counted: NewsKind;
  readonly pick: RegionPick;
  /** 공고지역 시도를 읽지 못한 건수다. */
  readonly unknown: number;
  readonly onNation: () => void;
  readonly onSido: (sido: string) => void;
}) {
  const [focused, setFocused] = useState<string | null>(null);
  const picked = scope === 'sido' ? look : null;
  const lookShapes = sidos.find(({ id }) => id === look)?.shapeKeys ?? [];
  return (
    <div data-slot='sido-picker'>
      <MapHead unplaced={{ 지역: unknown }}>
        <WholeButton pressed={scope === 'nation'} onClick={onNation}>
          전국
        </WholeButton>
      </MapHead>
      <SidoFrame
        sidos={sidos}
        counted={counted}
        labels={
          <SidoLabels
            sidos={sidos}
            look={look}
            picked={picked}
            focused={focused}
            onPress={onSido}
          />
        }
      >
        <SidoMap
          label='시도 고르기'
          selected={picked}
          onSelect={onSido}
          onKeyboardFocus={setFocused}
          items={sidos.map(({ id, name, countText, shapeKeys, step }) => ({
            id,
            shapeKeys,
            ...shapeFill({ step }),
            label: `${name} ${countText}`
          }))}
        >
          {/* 옆 타일에 보이는 시도의 테두리다. 전국을 보는 중에도 어느 시도의 타일인지 말한다. 이웃 도형에 덮이지 않게 맨 위에 다시 그린다. */}
          <g aria-hidden className='sido-map-outline text-tile-ink'>
            {drawableShapeKeys(lookShapes).map((key) => (
              <SidoShape key={key} shapeKey={key} />
            ))}
          </g>
        </SidoMap>
      </SidoFrame>
    </div>
  );
}
