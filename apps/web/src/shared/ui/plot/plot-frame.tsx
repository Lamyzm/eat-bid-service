/**
 * @module 책임: 그림 칸의 폭(과 넓은 판에서 커지는 높이·크게 보기 판에서 남은 자리를 채우는 높이)을 재서 같은 크기의 SVG 틀을 주고, 층(점·축·글)과
 * SVG 뒤에 까는 바탕 층(수천 점의 canvas 같은 것)은 받은 크기로 그리게 한다. 높이는 처음부터(커지는 칸도 CSS가 첫 칠부터) 정해 흔들림이 없다.
 */
'use client';

import {
  type CSSProperties,
  type ReactNode,
  type SVGProps,
  useCallback,
  useLayoutEffect,
  useState
} from 'react';

/** 넓은 판에서 커지는 그림의 높이 끝(px)이다. 2560 화면의 내 지역 그림 칸(폭 약 900)이 2:1로 닿는 높이에 여유를 더했다(§9.6). */
const GROW_MAX_PX = 480;

/**
 * 넓은 판에서 폭 대 높이 2:1로 커지는 그림 칸의 꼴이다. `minHeight`보다 낮아지지 않고 480을 넘지 않는다. 높이를 JS로 재서 정하지 않고
 * CSS `aspect-ratio`가 첫 칠부터 정하므로 그림을 받은 뒤 아래 칸이 밀리지 않는다(CLS 0). 두 보기(분포 막대·누적 곡선)가 같은 꼴을 써야 보기를
 * 바꿔도 높이가 같다.
 */
export function growingPlotStyle(minHeight: number): CSSProperties {
  return {
    minHeight,
    maxHeight: Math.max(minHeight, GROW_MAX_PX),
    aspectRatio: '2 / 1'
  };
}

/**
 * 크게 보기 판에서 남은 세로 자리를 다 채우는 그림 칸의 꼴이다. 부모는 세로 flex이고 높이가 정해져 있어야 한다. `minHeight`보다 낮아지지
 * 않는다 — 낮은 창에서도 축과 점이 읽힌다.
 */
export const FILL_PLOT_CLASS = 'min-h-0 flex-1';

interface PlotFrameProps {
  /** 그림 높이(px)다. 폭이 재지기 전에도 이 높이를 차지해 아래 칸이 밀리지 않는다(CLS 0). */
  readonly height: number;
  /** 넓은 판에서 `height`를 최소로 두고 2:1로 커진다(`growingPlotStyle`). 층은 잰 높이를 받는다. */
  readonly grow?: boolean;
  /** 크게 보기 판에서 남은 세로 자리를 채운다(`FILL_PLOT_CLASS`). `height`는 최소 높이다. 층은 잰 높이를 받는다. */
  readonly fill?: boolean;
  /** 그림이 말하는 것 한 문장이다. 숫자는 그림 아래 숨은 요약이나 옆 표가 따로 갖는다(팁은 키보드로 닿지 않는다). */
  readonly label: string;
  readonly children: (width: number, height: number) => ReactNode;
  /**
   * SVG 뒤에 까는 바탕 층이다. 같은 크기를 받아 틀 왼쪽 위에 겹쳐 그린다(예: 수천 점을 그리는 canvas). 바탕은 짚을 수 없어야 하므로 그리는 쪽이
   * `pointer-events: none`을 둔다.
   */
  readonly renderBackground?: (width: number, height: number) => ReactNode;
  readonly svgProps?: Omit<SVGProps<SVGSVGElement>, 'width' | 'height' | 'viewBox' | 'ref'>;
  /** 틀 요소를 받는다. 팁(`PlotTooltip`)이 점 좌표를 화면 좌표로 옮길 때 이 틀의 자리를 쓴다. */
  readonly onFrame?: (frame: HTMLDivElement | null) => void;
}

export function PlotFrame({
  height: minHeight,
  grow = false,
  fill = false,
  label,
  children,
  renderBackground,
  svgProps,
  onFrame
}: PlotFrameProps) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [grown, setGrown] = useState<number | null>(null);
  const height = grow || fill ? Math.max(minHeight, grown ?? minHeight) : minHeight;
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
      if (entry === undefined) return;
      setWidth(Math.floor(entry.contentRect.width));
      setGrown(Math.floor(entry.contentRect.height));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);
  return (
    <div
      ref={attach}
      className={fill ? `relative w-full ${FILL_PLOT_CLASS}` : 'relative w-full'}
      style={
        fill ? { minHeight } : grow ? growingPlotStyle(minHeight) : { height: minHeight }
      }
    >
      {width > 0 && renderBackground !== undefined ? renderBackground(width, height) : null}
      {/* 바탕 층(절대 위치) 위에 서도록 SVG도 자리 잡은 요소로 둔다 — 그리기 순서상 뒤에 와야 점·하한선이 바탕을 덮는다. */}
      <svg
        role='img'
        aria-label={label}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className='relative block overflow-visible'
        {...svgProps}
      >
        {width > 0 ? children(width, height) : null}
      </svg>
    </div>
  );
}
