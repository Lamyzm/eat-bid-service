/**
 * @module 책임: 그림 하나의 가로 확대 — 가로로 끌어 고른 구간으로 좁히기, Ctrl+휠로 넓히고 좁히기, 끄는 동안의 고른 칸 표시와 팁 닫기 — 를
 * 쥐고 고른 가로 범위를 부르는 쪽에 돌려준다. 그림이 무엇인지는 모른다: 가로 값과 화면 자리의 대응(그림 칸 왼쪽·오른쪽 px)만 받는다.
 * 휠만 굴려서는 확대하지 않는다 — 화면을 내리려던 손이 그림을 바꾸지 않게 한다.
 */
'use client';

import {
  createContext,
  type PointerEvent,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState
} from 'react';

export type XDomain = readonly [number, number];

/** 이보다 짧게 끌면 확대가 아니라 누른 것으로 본다(px). */
const MIN_DRAG_PX = 12;
/** Ctrl+휠 한 번에 넓히고 좁히는 몫이다. */
const WHEEL_STEP = 0.2;

/** 끄는 중인가. 그림 팁(`PlotTooltip`)이 읽어 끄는 동안 닫힌다 — 고른 칸 위에 옛 점의 팁이 떠 있으면 범위 글을 가린다. */
const ZoomDragging = createContext(false);

export function useZoomDragging(): boolean {
  return useContext(ZoomDragging);
}

interface ZoomLayerProps {
  /** 전체 가로 범위다. 확대는 이 안에서만 한다. */
  readonly full: XDomain;
  /** 지금 보이는 가로 범위다. 확대하지 않았으면 `full`과 같다. */
  readonly domain: XDomain;
  readonly onDomainChange: (domain: XDomain) => void;
  /** 틀 왼쪽·오른쪽에서 그림 칸까지의 거리(px)다. 이 안쪽이 `domain`에 맞춰 그려진다. */
  readonly inset: { readonly left: number; readonly right: number };
  /** 고른 칸 위에 띄울 범위 글이다(예: `+0.05~+0.30%p`). */
  readonly formatRange?: (domain: XDomain) => string;
  /** 가장 좁게 볼 범위 폭이다. 그보다 좁히면 칸 하나가 화면을 다 덮어 읽을 것이 없다. */
  readonly minSpan: number;
  readonly children: ReactNode;
}

function clampDomain(next: XDomain, full: XDomain, minSpan: number): XDomain {
  const span = Math.max(minSpan, next[1] - next[0]);
  if (span >= full[1] - full[0]) return full;
  const start = Math.min(full[1] - span, Math.max(full[0], next[0]));
  return [start, start + span];
}

interface Drag {
  readonly fromPx: number;
  readonly toPx: number;
  readonly from: number;
  readonly to: number;
}

export function ZoomLayer({
  full,
  domain,
  onDomainChange,
  inset,
  formatRange,
  minSpan,
  children
}: ZoomLayerProps) {
  const box = useRef<HTMLDivElement | null>(null);
  // 끄는 자리는 사건이 올 때 잰 틀 안 px와 그 자리의 가로 값을 함께 쥔다 — 그리는 동안 요소 크기를 다시 재지 않는다.
  const [drag, setDrag] = useState<Drag | null>(null);
  const pointAt = (clientX: number): { readonly px: number; readonly value: number } => {
    const rect = box.current?.getBoundingClientRect();
    if (rect === undefined) return { px: 0, value: domain[0] };
    const width = Math.max(1, rect.width - inset.left - inset.right);
    const px = Math.min(rect.width - inset.right, Math.max(inset.left, clientX - rect.left));
    return { px, value: domain[0] + ((px - inset.left) / width) * (domain[1] - domain[0]) };
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // 범례 켜고 끄기 같은 단추를 누른 것은 끌기가 아니다.
    if (event.button !== 0 || (event.target as Element).closest('button') !== null) return;
    const point = pointAt(event.clientX);
    setDrag({ fromPx: point.px, toPx: point.px, from: point.value, to: point.value });
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag === null) return;
    const point = pointAt(event.clientX);
    // 끌기로 본 뒤에만 포인터를 붙든다 — 누르자마자 붙들면 그림 틀의 누름(초점)이 틀 대신 이 칸에 간다. 붙든 뒤에는 틀 밖에서 놓아도 받는다.
    if (
      Math.abs(point.px - drag.fromPx) >= MIN_DRAG_PX &&
      !event.currentTarget.hasPointerCapture(event.pointerId)
    )
      event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ ...drag, toPx: point.px, to: point.value });
  };
  const onPointerUp = () => {
    if (drag === null) return;
    setDrag(null);
    if (Math.abs(drag.toPx - drag.fromPx) < MIN_DRAG_PX) return;
    onDomainChange(
      clampDomain([Math.min(drag.from, drag.to), Math.max(drag.from, drag.to)], full, minSpan)
    );
  };
  // Ctrl+휠은 브라우저 화면 확대와 겹친다. React의 휠 사건은 수동(passive)이라 막을 수 없어 직접 단다. 손잡이는 지금 값을 효과에서 받는다.
  const latest = useRef({ domain, full, minSpan, onDomainChange, pointAt });
  useEffect(() => {
    latest.current = { domain, full, minSpan, onDomainChange, pointAt };
  });
  useEffect(() => {
    const element = box.current;
    if (element === null) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const now = latest.current;
      const center = now.pointAt(event.clientX).value;
      const factor = event.deltaY > 0 ? 1 + WHEEL_STEP : 1 - WHEEL_STEP;
      now.onDomainChange(
        clampDomain(
          [center - (center - now.domain[0]) * factor, center + (now.domain[1] - center) * factor],
          now.full,
          now.minSpan
        )
      );
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);
  const width = drag === null ? 0 : Math.abs(drag.toPx - drag.fromPx);
  const dragging = drag !== null && width >= MIN_DRAG_PX;
  return (
    <div
      ref={box}
      data-slot='zoom-layer'
      // 커서가 옆으로 끄는 꼴이라 처음 연 사람도 끌어 볼 수 있다는 것을 안다(띠에 안내 문장을 두지 않는다, §9.6).
      className='relative flex min-h-0 flex-1 touch-pan-y flex-col select-none **:cursor-ew-resize'
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
    >
      <ZoomDragging.Provider value={dragging}>{children}</ZoomDragging.Provider>
      {drag === null || !dragging ? null : (
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-y-0 rounded-chip border border-dashed border-ink-1 bg-ink-1/5'
          style={{ left: Math.min(drag.fromPx, drag.toPx), width }}
        >
          {formatRange === undefined ? null : (
            <span className='absolute top-1 left-1/2 -translate-x-1/2 rounded-chip bg-panel px-1 text-label font-semibold whitespace-nowrap text-ink-1 tabular-nums'>
              {formatRange([Math.min(drag.from, drag.to), Math.max(drag.from, drag.to)])}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function isZoomed(domain: XDomain, full: XDomain): boolean {
  return domain[0] !== full[0] || domain[1] !== full[1];
}

/**
 * 확대 범위 상태다. 전체 범위(`full`)가 바뀌면(기간을 바꿈) 옛 확대는 뜻이 없어 전체로 돌아간다 — 확대하지 않았는데 `확대 중`이 뜨지
 * 않게 한다.
 */
export function useZoomDomain(full: XDomain) {
  const key = `${full[0]}|${full[1]}`;
  const [state, setState] = useState<{ readonly key: string; readonly domain: XDomain }>({
    key,
    domain: full
  });
  const domain = state.key === key ? state.domain : full;
  return {
    domain,
    zoomed: isZoomed(domain, full),
    setDomain: (next: XDomain) => setState({ key, domain: next }),
    reset: () => setState({ key, domain: full })
  };
}
