/** @module 책임: 하루 그림이 쓰는 붓 — 둥근 네모, 둥근 막대, 동그라미, 마름모, 글 — 를 canvas에 그린다. 무엇을 뜻하는 표시인지는 모른다. */

export interface Ring {
  readonly width: number;
  readonly color: string;
}

export function roundBox(
  context: CanvasRenderingContext2D,
  { x, y, width, height, radius }: Rect & { readonly radius: number }
): void {
  context.beginPath();
  context.roundRect(x, y, Math.max(0, width), Math.max(0, height), Math.max(0, radius));
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 가운데가 (x, y)인 둥근 막대다. */
export function fillPill(
  context: CanvasRenderingContext2D,
  { x, y, width, height }: Rect,
  color: string
): void {
  roundBox(context, {
    x: x - width / 2,
    y: y - height / 2,
    width,
    height,
    radius: height / 2
  });
  context.fillStyle = color;
  context.fill();
}

export function fillDisc(
  context: CanvasRenderingContext2D,
  { x, y, radius }: { readonly x: number; readonly y: number; readonly radius: number },
  color: string,
  ring: Ring
): void {
  const disc = (size: number, fill: string) => {
    context.beginPath();
    context.arc(x, y, size, 0, 2 * Math.PI);
    context.fillStyle = fill;
    context.fill();
  };
  if (ring.width > 0) disc(radius + ring.width, ring.color);
  disc(radius, color);
}

/** 빗변의 테가 둥근 표시의 테와 같은 두께로 보이도록 꼭짓점 쪽을 더 내민다. */
const DIAMOND_RING = 1.4;

export function fillDiamond(
  context: CanvasRenderingContext2D,
  { x, y, radius }: { readonly x: number; readonly y: number; readonly radius: number },
  color: string,
  ring: Ring
): void {
  const diamond = (size: number, fill: string) => {
    context.beginPath();
    context.moveTo(x, y - size);
    context.lineTo(x + size, y);
    context.lineTo(x, y + size);
    context.lineTo(x - size, y);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
  };
  if (ring.width > 0) diamond(radius + ring.width * DIAMOND_RING, ring.color);
  diamond(radius, color);
}

export function writeText(
  context: CanvasRenderingContext2D,
  text: string,
  { x, y }: { readonly x: number; readonly y: number },
  { font, color, align = 'left' }: TextStyle
): void {
  context.font = font;
  context.textAlign = align;
  context.textBaseline = 'middle';
  context.fillStyle = color;
  context.fillText(text, x, y);
}

export interface TextStyle {
  readonly font: string;
  readonly color: string;
  readonly align?: CanvasTextAlign;
}

export function textWidth(context: CanvasRenderingContext2D, text: string, font: string): number {
  context.font = font;
  return context.measureText(text).width;
}

/** 너비에 들어갈 때까지 끝을 줄인다. */
export function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  font: string,
  width: number
): string {
  if (textWidth(context, text, font) <= width) return text;
  for (let length = text.length - 1; length > 0; length--) {
    const cut = `${text.slice(0, length)}…`;
    if (textWidth(context, cut, font) <= width) return cut;
  }
  return '';
}
