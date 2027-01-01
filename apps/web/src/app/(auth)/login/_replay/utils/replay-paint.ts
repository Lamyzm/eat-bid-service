/**
 * @module 책임: 한 순간의 그림 목록을 canvas에 칠한다. 색은 테마 토큰(`--eb-login-*`)을 읽어 쓰고 여기에는 색값을 두지 않는다. 섞은 색은 브라우저의
 * `color-mix` 대신 직접 셈한다 — 지원 하한인 Chrome 109가 그것을 모른다.
 */
import type { LabelMark, Mark, Panel, ReplayFrame, Tone } from './replay-shapes';

type Rgb = readonly [red: number, green: number, blue: number];

const TONES: readonly Tone[] = [
  'tile-opening',
  'tile-winner',
  'tile-nation',
  'ray',
  'ray-mid',
  'ray-top',
  'face',
  'hand',
  'pin',
  'bid',
  'below',
  'won',
  'on-won',
  'note',
  'floor',
  'below-floor',
  'map',
  'map-near'
];

/** 섞은 정도를 이만큼의 계단으로 나눠 한 번 만든 색을 다시 쓴다. 한 순간에 네모가 293개라 매번 만들면 낭비다. */
const BLEND_STEPS = 16;

function rgbOf(token: string): Rgb {
  // 배포본의 CSS는 `#ffffff`를 `#fff`로 줄인다.
  const hex = token.trim().slice(1);
  const wide = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
  return [0, 2, 4].map((at) => Number.parseInt(wide.slice(at, at + 2), 16)) as unknown as Rgb;
}

export interface Palette {
  readonly plain: (tone: Tone) => string;
  readonly blended: (from: Tone, to: Tone, ratio: number) => string;
  readonly fontFamily: string;
}

export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element);
  const colors = new Map(
    TONES.map((tone) => [tone, rgbOf(style.getPropertyValue(`--eb-login-${tone}`))])
  );
  const made = new Map<string, string>();
  const blended = (from: Tone, to: Tone, ratio: number) => {
    const step = Math.round(ratio * BLEND_STEPS);
    const key = `${from} ${to} ${step}`;
    const known = made.get(key);
    if (known !== undefined) return known;
    const [a, b] = [colors.get(from)!, colors.get(to)!];
    const hex = a.map((value, channel) =>
      Math.round(value + ((b[channel]! - value) * step) / BLEND_STEPS)
        .toString(16)
        .padStart(2, '0')
    );
    const color = `#${hex.join('')}`;
    made.set(key, color);
    return color;
  };
  return { plain: (tone) => blended(tone, tone, 0), blended, fontFamily: style.fontFamily };
}

function paintLabel(context: CanvasRenderingContext2D, mark: LabelMark, palette: Palette): void {
  context.fillStyle = palette.plain(mark.tone);
  context.font = `${mark.weight} ${mark.size}px ${palette.fontFamily}`;
  context.textAlign = mark.align;
  context.textBaseline = 'middle';
  context.fillText(mark.text, mark.x, mark.y);
}

function paintMark(context: CanvasRenderingContext2D, mark: Mark, palette: Palette): void {
  if (mark.opacity <= 0) return;
  context.globalAlpha = mark.opacity;
  switch (mark.kind) {
    case 'box': {
      const { x, y, width, height } = mark;
      context.save();
      context.translate(x, y);
      if (mark.rotation !== 0) context.rotate((mark.rotation * Math.PI) / 180);
      context.fillStyle = palette.blended(mark.from, mark.to, mark.blend);
      context.beginPath();
      context.roundRect(-width / 2, -height / 2, width, height, mark.radius);
      context.fill();
      context.restore();
      return;
    }
    case 'disc':
      context.fillStyle = palette.plain(mark.tone);
      context.beginPath();
      context.arc(mark.x, mark.y, mark.radius, 0, Math.PI * 2);
      context.fill();
      return;
    case 'hand': {
      const turn = (mark.angle * Math.PI) / 180;
      context.strokeStyle = palette.plain('hand');
      context.lineCap = 'round';
      context.lineWidth = mark.width;
      context.beginPath();
      context.moveTo(mark.x, mark.y);
      context.lineTo(mark.x + mark.length * Math.sin(turn), mark.y - mark.length * Math.cos(turn));
      context.stroke();
      return;
    }
    case 'band':
      context.fillStyle = palette.plain(mark.tone);
      context.fillRect(mark.x, mark.y, mark.width, mark.height);
      return;
    case 'label':
      paintLabel(context, mark, palette);
  }
}

function clipTo(context: CanvasRenderingContext2D, { x, y, width, height, radius }: Panel): void {
  context.beginPath();
  context.roundRect(x, y, width, height, Math.min(radius, width / 2, height / 2));
  context.clip();
}

/** `width`·`height`는 canvas의 CSS 픽셀, `density`는 화면 배율이다. */
export function paintFrame(
  canvas: HTMLCanvasElement,
  { layers }: ReplayFrame,
  palette: Palette,
  {
    width,
    height,
    density
  }: { readonly width: number; readonly height: number; readonly density: number }
): void {
  const [columns, rows] = [Math.round(width * density), Math.round(height * density)];
  if (canvas.width !== columns) canvas.width = columns;
  if (canvas.height !== rows) canvas.height = rows;
  const context = canvas.getContext('2d');
  if (context === null) return;
  context.setTransform(columns / width, 0, 0, rows / height, 0, 0);
  context.clearRect(0, 0, width, height);
  for (const { clip, marks } of layers) {
    context.save();
    if (clip !== null) clipTo(context, clip);
    for (const mark of marks) paintMark(context, mark, palette);
    context.restore();
  }
}
