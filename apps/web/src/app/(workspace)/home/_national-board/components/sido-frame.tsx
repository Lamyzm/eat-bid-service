/**
 * @module 책임: 시도 지도의 틀과 그 위의 이름표(시도 이름과 건수)를 그린다. 이름표가 작은 시도의 도형을 가리므로, 고르는 지도에서는 이름표를 눌러도 그 시도가
 * 골라지고 고른 표시도 이름표에 함께 선다.
 */
import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';

import type { NewsKind } from '../utils/news';
import type { SidoView } from '../utils/present-regions';
import { MAP_FRAME, sidoSpot } from '../utils/sido-spots';
import { SidoFlash } from './sido-flash';
import './national-map.css';

const FRAME_STYLE = {
  aspectRatio: MAP_FRAME.aspectRatio,
  '--canvas-width': MAP_FRAME.canvasWidth,
  '--canvas-left': MAP_FRAME.canvasLeft
} as CSSProperties;

const EASED = 'transition-[fill,fill-opacity] duration-(--motion-duration-enter)';

/** 도형의 칠이다. 0건인 시도는 0건인 시군구 타일처럼 옅은 판 색으로 자리를 남긴다. 건수가 바뀌면 짙기가 이어서 바뀐다. */
export function shapeFill({ heat }: Pick<SidoView, 'heat'>): {
  readonly className: string;
  readonly fillOpacity: number;
} {
  return heat === 0
    ? { className: cn(EASED, 'fill-panel'), fillOpacity: 0.35 }
    : { className: cn(EASED, 'fill-tile-mark'), fillOpacity: heat };
}

export function SidoFrame({
  sidos,
  counted,
  look = null,
  picked = null,
  focused = null,
  onPress,
  children
}: {
  readonly sidos: readonly SidoView[];
  /** 무엇을 센 건수인가다. */
  readonly counted: NewsKind;
  /** 옆의 시군구 타일에 보이는 시도다. */
  readonly look?: string | null;
  /** 고른 시도다. 전국을 보는 중이면 null이다. */
  readonly picked?: string | null;
  /** 키보드 초점이 있는 시도다. 도형의 초점 고리는 이름표에 가릴 수 있어 이름표에도 그린다. */
  readonly focused?: string | null;
  /** 고르는 지도일 때만 준다. */
  readonly onPress?: (sido: string) => void;
  /** 지도다. */
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='sido-area'>
      <div data-slot='sido-frame' style={FRAME_STYLE}>
        {children}
        <SidoFlash sidos={sidos} counted={counted} />
        {/* 이름과 건수는 지도 단추나 큰 숫자가 이미 말한다. 이름표를 누르는 것은 마우스와 손가락의 지름길이고 키보드는 지도 단추를 쓴다. */}
        <div aria-hidden data-slot='sido-labels' data-pickable={onPress ? '' : undefined}>
          {sidos.map(({ id, name, count, shapeKeys }) => {
            const spot = sidoSpot(shapeKeys);
            return spot === null ? null : (
              <span
                key={id}
                role='presentation'
                data-look={id === look || undefined}
                data-picked={id === picked || undefined}
                data-focused={id === focused || undefined}
                data-crowded={spot.crowded || undefined}
                style={{ left: `${spot.left}%`, top: `${spot.top}%` }}
                onClick={onPress && (() => onPress(id))}
              >
                {name}
                <b>
                  <FlowText>{count === 0 ? '–' : groupDigits(count)}</FlowText>
                </b>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
