/**
 * @module 책임: 크게 보기 가로 확대의 셈 — 범위를 전체 안에 가두기, 한 자리를 가운데 두고 넓히고 좁히기, 옆으로 옮기기, 휠 사건을 확대·옮기기·
 * 브라우저에 돌려주기 중 하나로 가르기(트랙패드 핀치와 마우스 Ctrl+휠 가르기 포함) — 를 화면 없이 정한다. 손잡이는 `zoom-layer`가 단다.
 */

export type XDomain = readonly [number, number];

/** 확대 상태가 지키는 한계다. 확대는 `full` 안에서만 하고 `minSpan`보다 좁히지 않는다. */
export interface ZoomBounds {
  readonly full: XDomain;
  readonly minSpan: number;
}

/** 범위를 전체 안에 가둔다. 폭은 `minSpan` 아래로 줄지 않고, 전체 폭 이상이면 전체로 돌아간다. 옮기기는 폭을 지킨 채 끝에서 멈춘다. */
export function clampDomain(next: XDomain, { full, minSpan }: ZoomBounds): XDomain {
  const span = Math.max(minSpan, next[1] - next[0]);
  // 좁혔다 넓히면 소수 셈이 전체 폭에 아주 조금 못 미친다. 그 끝도 전체로 본다 — `확대 중`이 남지 않게.
  if (span >= (full[1] - full[0]) * (1 - 1e-9)) return full;
  const start = Math.min(full[1] - span, Math.max(full[0], next[0]));
  return [start, start + span];
}

/** `center` 자리를 제자리에 둔 채 폭을 `factor`배로 바꾼다(1보다 작으면 확대). */
export function zoomAround(
  domain: XDomain,
  bounds: ZoomBounds,
  center: number,
  factor: number
): XDomain {
  return clampDomain(
    [center - (center - domain[0]) * factor, center + (domain[1] - center) * factor],
    bounds
  );
}

/** 보이는 폭의 `fraction`만큼 옆으로 옮긴다(양수면 오른쪽). */
export function panBy(domain: XDomain, bounds: ZoomBounds, fraction: number): XDomain {
  const shift = (domain[1] - domain[0]) * fraction;
  return clampDomain([domain[0] + shift, domain[1] + shift], bounds);
}

export function isZoomed(domain: XDomain, full: XDomain): boolean {
  return domain[0] !== full[0] || domain[1] !== full[1];
}

/** 휠 사건에서 가르는 데 쓰는 값만 받는다(시험이 DOM 없이 만든다). */
export interface WheelInput {
  readonly ctrlKey: boolean;
  readonly deltaMode: number;
  readonly deltaX: number;
  readonly deltaY: number;
}

/** 마우스 휠 한 칸은 브라우저마다 100~120px 안팎이다. 핀치는 한 사건에 몇 px라 이보다 한참 작다. */
const PINCH_MAX_DELTA = 50;

/**
 * 트랙패드 핀치인가. Chrome·Edge·Firefox는 핀치를 Ctrl+휠 사건으로 보내 마우스 Ctrl+휠과 키 상태로는 가를 수 없다. 핀치는 px 단위
 * (`deltaMode` 0)의 작은 소수 값을 잇달아 보내고, 마우스 휠은 한 칸이 큰 값이거나 줄 단위다. 셋을 다 만족할 때만 핀치로 본다 — 틀리면
 * 마우스 Ctrl+휠을 가로채 브라우저 글자 키우기를 막으므로(WCAG 1.4.4) 애매하면 브라우저에 돌려준다.
 *
 * 브라우저 확대를 키우면 마우스 한 칸이 CSS px로 작아진다(300%에서 100 → 33.33, 작은 소수). 그래서 크기는 `pixelScale`(화면 px 대 CSS px,
 * 곧 `devicePixelRatio`)을 곱해 화면 px로 되돌려 견준다. 소수인지는 받은 값 그대로 본다 — 되돌린 값은 핀치의 작은 소수도 정수로 만들 수 있다.
 */
export function isPinch(event: WheelInput, pixelScale = 1): boolean {
  return (
    event.ctrlKey &&
    event.deltaMode === 0 &&
    Math.abs(event.deltaY * Math.max(1, pixelScale)) < PINCH_MAX_DELTA &&
    !Number.isInteger(event.deltaY)
  );
}

/** 줄·쪽 단위 휠을 px로 옮긴다. 줄 하나는 글 한 줄(16), 쪽 하나는 판 한 화면쯤(400)으로 본다. */
function pixels(delta: number, deltaMode: number): number {
  return deltaMode === 1 ? delta * 16 : deltaMode === 2 ? delta * 400 : delta;
}

/** 한 사건에서 가장 크게 움직이는 px다. 빠르게 굴린 휠 한 번이 범위를 한꺼번에 날리지 않게 한다. */
const MAX_STEP_PX = 300;
/** 휠 px당 폭 배율이다. 마우스 한 칸(100px)이 약 20% 넓히거나 좁힌다. */
const WHEEL_RATE = 0.002;
/** 핀치 px당 폭 배율이다. 핀치는 한 사건이 작아 휠보다 크게 친다. */
const PINCH_RATE = 0.01;

export type WheelIntent =
  | { readonly kind: 'zoom'; readonly factor: number }
  | { readonly kind: 'pan'; readonly fraction: number };

/**
 * 크게 보기 판 그림 위 휠 사건 하나를 가른다. null이면 손대지 않고 브라우저에 돌려준다(마우스 Ctrl+휠 = 글자 키우기).
 * 가로로 더 크게 민 트랙패드 사건은 옮기기, 나머지 휠은 확대(아래로 굴리면 넓게)다. `widthPx`는 그림 칸 폭, `pixelScale`은
 * `devicePixelRatio`다(`isPinch`).
 */
export function wheelIntent(
  event: WheelInput,
  widthPx: number,
  pixelScale = 1
): WheelIntent | null {
  if (event.ctrlKey && !isPinch(event, pixelScale)) return null;
  const dx = pixels(event.deltaX, event.deltaMode);
  const dy = pixels(event.deltaY, event.deltaMode);
  if (!event.ctrlKey && Math.abs(dx) > Math.abs(dy))
    return { kind: 'pan', fraction: dx / Math.max(1, widthPx) };
  const step = Math.max(-MAX_STEP_PX, Math.min(MAX_STEP_PX, dy));
  return { kind: 'zoom', factor: Math.exp(step * (event.ctrlKey ? PINCH_RATE : WHEEL_RATE)) };
}
