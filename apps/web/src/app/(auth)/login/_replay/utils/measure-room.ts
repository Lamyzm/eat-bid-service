/** @module 책임: CSS가 놓은 칸 셋의 자리와 모서리, 그림 글자의 크기를 지금 화면에서 잰다. 자리를 정하는 수는 여기 두지 않는다. */
import type { ReplayRoom } from './replay-places';
import type { Rect } from './replay-shapes';

export interface ReplayTiles {
  readonly main: Element;
  readonly next: Element;
  readonly last: Element;
}

const cornerOf = (tile: Element) => Number.parseFloat(getComputedStyle(tile).borderTopLeftRadius);

/** 다른 화면에 가려 숨은 그림은 폭이 없어 null이다. */
export function measureRoom(
  canvas: HTMLCanvasElement,
  { main, next, last }: ReplayTiles
): ReplayRoom | null {
  const whole = canvas.getBoundingClientRect();
  if (whole.width === 0) return null;
  const placeOf = (tile: Element): Rect => {
    const { left, top, width, height } = tile.getBoundingClientRect();
    return { x: left - whole.left, y: top - whole.top, width, height };
  };
  return {
    width: whole.width,
    height: whole.height,
    main: placeOf(main),
    next: placeOf(next),
    last: placeOf(last),
    radius: cornerOf(main),
    slotRadius: cornerOf(next),
    textSize: Number.parseFloat(getComputedStyle(canvas).fontSize)
  };
}
