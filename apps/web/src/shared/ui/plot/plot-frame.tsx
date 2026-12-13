/**
 * @module 책임: 그림 칸의 폭을 재서 같은 폭의 SVG 틀을 주고, 층(점·축·글)은 받은 폭으로 그리게 한다. 높이는 처음부터 정해 흔들림이 없다.
 */
'use client';

import { type ReactNode, type SVGProps, useCallback, useLayoutEffect, useState } from 'react';

interface PlotFrameProps {
  /** 그림 높이(px)다. 폭이 재지기 전에도 이 높이를 차지해 아래 칸이 밀리지 않는다(CLS 0). */
  readonly height: number;
  /** 그림이 말하는 것 한 문장이다. 숫자는 그림 아래 숨은 요약이나 옆 표가 따로 갖는다(팁은 키보드로 닿지 않는다). */
  readonly label: string;
  readonly children: (width: number) => ReactNode;
  readonly svgProps?: Omit<SVGProps<SVGSVGElement>, 'width' | 'height' | 'viewBox' | 'ref'>;
  /** 틀 요소를 받는다. 팁(`PlotTooltip`)이 점 좌표를 화면 좌표로 옮길 때 이 틀의 자리를 쓴다. */
  readonly onFrame?: (frame: HTMLDivElement | null) => void;
}

export function PlotFrame({ height, label, children, svgProps, onFrame }: PlotFrameProps) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  // ref 콜백을 고정한다. 그릴 때마다 새 함수면 React가 null과 요소를 번갈아 넣어 관찰기를 다시 단다.
  const attach = useCallback(
    (node: HTMLDivElement | null) => {
      setBox(node);
      onFrame?.(node);
    },
    [onFrame]
  );
  // 폭은 그리기 전에 잰다 — 첫 칠 뒤에 재면 빈 그림이 한 번 보였다 채워진다.
  useLayoutEffect(() => {
    if (box === null) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);
  return (
    <div ref={attach} className='relative w-full' style={{ height }}>
      <svg
        role='img'
        aria-label={label}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className='block overflow-visible'
        {...svgProps}
      >
        {width > 0 ? children(width) : null}
      </svg>
    </div>
  );
}
