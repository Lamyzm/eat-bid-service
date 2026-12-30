/** @module 책임: 접힌 칸과 펼친 판의 시도 지도가 함께 쓰는 틀, 소식이 늘어난 시도의 번쩍임, 건수에 따른 도형의 칠을 그린다. */
import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

import type { NewsKind } from '../utils/news';
import type { SidoView } from '../utils/present-regions';
import { MAP_FRAME } from '../utils/sido-spots';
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
  labels = null,
  children
}: {
  readonly sidos: readonly SidoView[];
  /** 무엇을 센 건수인가다. */
  readonly counted: NewsKind;
  /** 지도 위의 이름표다. 접힌 칸의 지도는 색만 보인다. */
  readonly labels?: ReactNode;
  /** 지도다. */
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='sido-area'>
      <div data-slot='sido-frame' style={FRAME_STYLE}>
        {children}
        <SidoFlash sidos={sidos} counted={counted} />
        {labels}
      </div>
    </div>
  );
}
