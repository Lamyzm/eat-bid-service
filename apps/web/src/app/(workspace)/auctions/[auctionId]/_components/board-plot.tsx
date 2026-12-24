/**
 * @module 책임: 펼침판 그림의 단위를 화면 글자 크기에 맞춘다. 넓은 화면은 기준 글자가 커지므로 글만 커지고 점과 값표가 그대로면 글이 값표를 넘친다. 그림은 늘 기준 글자
 * 16px의 자리로 셈하고, 틀이 통째로 키운다.
 */
'use client';

import type { CSSProperties, ReactNode, SVGProps } from 'react';

import { cn } from '@/shared/lib/cn';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';

const BASE_FONT = 16;
/** 그림이 자기 높이로 칸을 받치면 아래 표가 길어져도 줄지 않는다. 높이는 틀만 정한다. */
const OUT_OF_FLOW = 'absolute top-0 left-0 block overflow-visible';

export interface PlotBox {
  readonly width: number;
  readonly height: number;
  /** 그림의 1이 화면에서 차지하는 px다. 포인터 자리를 그림의 자리로 옮길 때 나눈다. */
  readonly unit: number;
}

/** 틀이 이미 키우므로 그 안의 글자 단은 기준 크기로 고정한다. */
const BASE_TEXT = {
  '--text-table': '13px',
  '--text-label': '14px',
  '--text-control': '15px'
} as CSSProperties;

function unitNow(): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / BASE_FONT;
}

export function BoardPlot({
  label,
  minHeight = 60,
  svgProps,
  onFrame,
  children
}: {
  readonly label: string;
  readonly minHeight?: number;
  readonly svgProps?: Omit<SVGProps<SVGSVGElement>, 'width' | 'height' | 'viewBox' | 'ref'>;
  readonly onFrame?: (frame: HTMLDivElement | null) => void;
  readonly children: (box: PlotBox) => ReactNode;
}) {
  return (
    <PlotFrame
      fill
      height={minHeight}
      label={label}
      svgProps={{ ...svgProps, className: cn(OUT_OF_FLOW, svgProps?.className) }}
      onFrame={onFrame}
    >
      {(width, height) => {
        // 폭을 잰 뒤에만 불리므로 서버에서는 돌지 않는다. 창 크기가 바뀌면 틀이 다시 재며 함께 읽힌다.
        const unit = unitNow();
        return (
          <g transform={unit === 1 ? undefined : `scale(${unit})`} style={BASE_TEXT}>
            {children({ width: width / unit, height: height / unit, unit })}
          </g>
        );
      }}
    </PlotFrame>
  );
}
