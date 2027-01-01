/**
 * @module 책임: 펼침판 그림의 단위를 화면 글자 크기에 맞춘다. 넓은 화면은 기준 글자가 커지므로 글만 커지고 점과 값표가 그대로면 글이 값표를 넘친다. 그림은 늘 기준 글자
 * 16px의 자리로 셈하고, 틀이 통째로 키운다.
 */
'use client';

import { useMemo, type CSSProperties, type ReactNode, type SVGProps } from 'react';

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
      {(width, height) => (
        <Scaled width={width} height={height}>
          {children}
        </Scaled>
      )}
    </PlotFrame>
  );
}

function Scaled({
  width,
  height,
  children
}: {
  readonly width: number;
  readonly height: number;
  readonly children: (box: PlotBox) => ReactNode;
}) {
  // 기준 글자를 읽으면 브라우저가 밀린 스타일을 그 자리에서 모두 셈한다. 틀의 크기가 바뀔 때만 읽는다. 폭을 잰 뒤에만 그려지므로 서버에서는 돌지 않는다.
  const box = useMemo((): PlotBox => {
    const unit = unitNow();
    return { width: width / unit, height: height / unit, unit };
  }, [width, height]);
  return (
    <g transform={box.unit === 1 ? undefined : `scale(${box.unit})`} style={BASE_TEXT}>
      {children(box)}
    </g>
  );
}
