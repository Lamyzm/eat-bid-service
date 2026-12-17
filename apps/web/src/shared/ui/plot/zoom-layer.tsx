/**
 * @module 책임: 크게 보기 판 그림 하나의 가로 확대 손잡이 — 끌어 고른 구간으로 좁히기, 그림 위 휠로 넓히고 좁히기(마우스 Ctrl+휠은 브라우저
 * 글자 키우기에 돌려주고 트랙패드 핀치만 받음), 그림에 초점이 있을 때 `+`·`-`와 Shift+←/→, 끄는 동안의 고른 칸 표시와 팁·범례 값 멈춤 — 과
 * 확대 상태(`useZoomDomain`)를 쥔다. 그림이 무엇인지는 모른다: 가로 값과 화면 자리의 대응(그림 칸 왼쪽·오른쪽 px)만 받는다. 셈은
 * `zoom-math`가 한다. 판에서만 쓰므로 그냥 휠도 확대다 — 판이 화면을 덮어 페이지를 내릴 일이 없다(screen-system §9.6).
 */
'use client';

import {
  createContext,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState
} from 'react';

import {
  clampDomain,
  isZoomed,
  panBy,
  wheelIntent,
  type XDomain,
  zoomAround,
  type ZoomBounds
} from './zoom-math';

export type { XDomain } from './zoom-math';

/** 이보다 짧게 끌면 확대가 아니라 누른 것으로 본다(px). */
const MIN_DRAG_PX = 12;
/** `+`·`-` 키와 띠 단추 한 번에 폭을 바꾸는 배율이다. */
const STEP_FACTOR = 0.8;
/** Shift+←/→ 한 번에 옮기는 몫(보이는 폭 대비)이다. */
const PAN_STEP = 0.1;

/** 끄는 중인가. 그림 팁(`PlotTooltip`)은 닫히고 범례는 기본 값에 머문다 — 고른 칸 위에 옛 점의 값이 남으면 범위 글과 다툰다. */
const ZoomDragging = createContext(false);

export function useZoomDragging(): boolean {
  return useContext(ZoomDragging);
}

/** 확대 상태와 다루기다. 판 띠의 −·+·전체 보기 단추와 그림 위 손잡이가 같은 것을 쓴다. */
export interface ZoomControl extends ZoomBounds {
  readonly domain: XDomain;
  readonly zoomed: boolean;
  /** 더 좁힐 수 있는가(가장 좁은 폭에 닿지 않음). */
  readonly canZoomIn: boolean;
  readonly setDomain: (domain: XDomain) => void;
  /** 폭을 `factor`배로 바꾼다. `center`를 비우면 보이는 범위 가운데가 제자리다. */
  readonly zoomBy: (factor: number, center?: number) => void;
  readonly panBy: (fraction: number) => void;
  /** 한 걸음 좁히고 넓힌다. `+`·`-` 키와 띠 단추가 쓴다. */
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly reset: () => void;
}

/**
 * 확대 범위 상태다. 전체 범위(`full`)가 바뀌면(기간을 바꿈) 옛 확대는 뜻이 없어 전체로 돌아간다 — 확대하지 않았는데 `확대 중`이 뜨지
 * 않게 한다.
 */
export function useZoomDomain(full: XDomain, minSpan: number): ZoomControl {
  const key = `${full[0]}|${full[1]}`;
  const [state, setState] = useState<{ readonly key: string; readonly domain: XDomain }>({
    key,
    domain: full
  });
  const domain = state.key === key ? state.domain : full;
  const bounds = { full, minSpan };
  const setDomain = (next: XDomain) => setState({ key, domain: clampDomain(next, bounds) });
  const zoomBy = (factor: number, center = (domain[0] + domain[1]) / 2) =>
    setState({ key, domain: zoomAround(domain, bounds, center, factor) });
  return {
    full,
    minSpan,
    domain,
    zoomed: isZoomed(domain, full),
    canZoomIn: domain[1] - domain[0] > minSpan * 1.001,
    setDomain,
    zoomBy,
    zoomIn: () => zoomBy(STEP_FACTOR),
    zoomOut: () => zoomBy(1 / STEP_FACTOR),
    panBy: (fraction) => setState({ key, domain: panBy(domain, bounds, fraction) }),
    reset: () => setState({ key, domain: full })
  };
}

interface ZoomLayerProps {
  readonly zoom: ZoomControl;
  /** 틀 왼쪽·오른쪽에서 그림 칸까지의 거리(px)다. 이 안쪽이 `domain`에 맞춰 그려진다. */
  readonly inset: { readonly left: number; readonly right: number };
  /** 고른 칸 위에 띄울 범위 글이다(예: `+0.05 ~ +0.30%p`). */
  readonly formatRange?: (domain: XDomain) => string;
  readonly children: ReactNode;
}

interface Drag {
  readonly fromPx: number;
  readonly toPx: number;
  readonly from: number;
  readonly to: number;
  /** 고른 칸의 위 끝(px)이다. 그림 위 범례 칸 아래부터라 범위 글이 범례를 덮지 않는다. */
  readonly topPx: number;
}

/** 범례 단추 같은 누르는 것 위의 사건은 그림 다루기가 아니다. */
const onControl = (target: EventTarget) =>
  target instanceof Element && target.closest('button') !== null;

export function ZoomLayer({ zoom, inset, formatRange, children }: ZoomLayerProps) {
  const box = useRef<HTMLDivElement | null>(null);
  // 끄는 자리는 사건이 올 때 잰 틀 안 px와 그 자리의 가로 값을 함께 쥔다 — 그리는 동안 요소 크기를 다시 재지 않는다.
  const [drag, setDrag] = useState<Drag | null>(null);
  const { domain } = zoom;
  const pointAt = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (rect === undefined) return { px: 0, value: domain[0], width: 1 };
    const width = Math.max(1, rect.width - inset.left - inset.right);
    const px = Math.min(rect.width - inset.right, Math.max(inset.left, clientX - rect.left));
    return { px, value: domain[0] + ((px - inset.left) / width) * (domain[1] - domain[0]), width };
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || onControl(event.target)) return;
    const point = pointAt(event.clientX);
    const top = box.current?.getBoundingClientRect().top ?? 0;
    const legend = box.current?.querySelector('[data-slot="plot-legend"]');
    const topPx =
      legend === null || legend === undefined ? 0 : legend.getBoundingClientRect().bottom - top;
    setDrag({ fromPx: point.px, toPx: point.px, from: point.value, to: point.value, topPx });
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
    zoom.setDomain([Math.min(drag.from, drag.to), Math.max(drag.from, drag.to)]);
  };
  // 그림을 짚는 방향키(그냥 ←/→)는 그림이 쓰고, 여기서는 Shift를 붙인 옮기기와 `+`·`-`만 받는다. Ctrl·⌘·Alt가 붙은 키는 브라우저 확대·
  // 단축키라 손대지 않는다.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey || onControl(event.target)) return;
    if (event.key === '+' || event.key === '=') zoom.zoomIn();
    else if (event.key === '-' || event.key === '_') zoom.zoomOut();
    else if (event.shiftKey && event.key === 'ArrowLeft') zoom.panBy(-PAN_STEP);
    else if (event.shiftKey && event.key === 'ArrowRight') zoom.panBy(PAN_STEP);
    else return;
    event.preventDefault();
  };
  // React의 휠 사건은 수동(passive)이라 막을 수 없어 직접 단다. 손잡이는 지금 값을 효과에서 받는다.
  const latest = useRef({ zoom, pointAt });
  useEffect(() => {
    latest.current = { zoom, pointAt };
  });
  useEffect(() => {
    const element = box.current;
    if (element === null) return;
    const onWheel = (event: WheelEvent) => {
      const now = latest.current;
      const point = now.pointAt(event.clientX);
      const intent = wheelIntent(event, point.width, window.devicePixelRatio || 1);
      // 마우스 Ctrl+휠은 브라우저 글자 키우기다 — 막지 않는다(WCAG 1.4.4).
      if (intent === null) return;
      event.preventDefault();
      if (intent.kind === 'pan') now.zoom.panBy(intent.fraction);
      else now.zoom.zoomBy(intent.factor, point.value);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);
  const width = drag === null ? 0 : Math.abs(drag.toPx - drag.fromPx);
  const dragging = drag !== null && width >= MIN_DRAG_PX;
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- 키는 안쪽 그림 틀(초점 자리)에서 올라온 것만 받는다. 이 칸은 초점을 받지 않는다
    <div
      ref={box}
      data-slot='zoom-layer'
      // 커서가 옆으로 끄는 꼴이라 처음 연 사람도 끌어 볼 수 있다는 것을 안다(띠에 안내 문장을 두지 않는다, §9.6). 범례 단추는 누르는 꼴이다.
      // 두 손가락 확대(브라우저 글자 키우기)는 막지 않는다 — Ctrl+휠을 돌려준 까닭(WCAG 1.4.4)과 같다.
      className='relative flex min-h-0 flex-1 touch-pan-y touch-pinch-zoom flex-col select-none **:cursor-ew-resize [&_button]:cursor-pointer'
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={onKeyDown}
    >
      <ZoomDragging.Provider value={dragging}>{children}</ZoomDragging.Provider>
      {drag === null || !dragging ? null : (
        <div
          aria-hidden='true'
          className='pointer-events-none absolute bottom-0 rounded-chip border border-dashed border-ink-1 bg-ink-1/5'
          style={{ left: Math.min(drag.fromPx, drag.toPx), width, top: drag.topPx }}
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
