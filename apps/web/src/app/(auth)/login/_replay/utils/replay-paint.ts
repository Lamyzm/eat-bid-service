/**
 * @module 책임: 한 순간의 그림 목록을 canvas에 칠한다. 색은 테마 토큰(`--eb-login-*`)을 읽어 쓰고 여기에는 색값을 두지 않는다. 섞은 색은 브라우저의
 * `color-mix` 대신 직접 셈한다 — 지원 하한인 Chrome 109가 그것을 모른다.
 */
import {
  FACE_RADIUS,
  FLOOR_Y,
  HOUR_HAND,
  MINUTE_HAND,
  PIN_RADIUS,
  type Tone
} from './replay-layout';
import type { FrameText, ReplayFrame } from './replay-shapes';

type PaintName = Tone | FrameText['tone'] | 'hand' | 'face' | 'floor' | 'below-floor';
type Rgb = readonly [red: number, green: number, blue: number];

const PAINT_NAMES: readonly PaintName[] = [
  'ray',
  'ray-mid',
  'ray-top',
  'map',
  'map-near',
  'bid',
  'below',
  'won',
  'on-won',
  'note',
  'floor',
  'hand',
  'face',
  'below-floor'
];

/** 섞은 정도를 이만큼의 계단으로 나눠 한 번 만든 색을 다시 쓴다. 한 순간에 네모가 293개라 매번 만들면 낭비다. */
const BLEND_STEPS = 16;
/** 이보다 작은 창에서는 그림 안 글이 겹친다. */
const SMALL_WINDOW = 260;

function rgbOf(token: string): Rgb {
  // 배포본의 CSS는 `#ffffff`를 `#fff`로 줄인다.
  const hex = token.trim().slice(1);
  const wide = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
  return [0, 2, 4].map((at) => Number.parseInt(wide.slice(at, at + 2), 16)) as unknown as Rgb;
}

export interface Palette {
  readonly plain: (name: PaintName) => string;
  readonly blended: (from: Tone, to: Tone, ratio: number) => string;
  readonly fontFamily: string;
}

export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element);
  const colors = new Map(
    PAINT_NAMES.map((name) => [name, rgbOf(style.getPropertyValue(`--eb-login-${name}`))])
  );
  const made = new Map<string, string>();
  const blended = (from: PaintName, to: PaintName, ratio: number) => {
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
  return { plain: (name) => blended(name, name, 0), blended, fontFamily: style.fontFamily };
}

function paintHands(
  context: CanvasRenderingContext2D,
  hands: NonNullable<ReplayFrame['hands']>,
  color: string
): void {
  context.globalAlpha = hands.opacity;
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineCap = 'round';
  for (const { angle, length, width } of [
    { angle: hands.hour, ...HOUR_HAND },
    { angle: hands.minute, ...MINUTE_HAND }
  ]) {
    const turn = (angle * Math.PI) / 180;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(100, 100);
    context.lineTo(100 + length * Math.sin(turn), 100 - length * Math.cos(turn));
    context.stroke();
  }
  context.beginPath();
  context.arc(100, 100, PIN_RADIUS, 0, Math.PI * 2);
  context.fill();
}

/** `size`는 창의 CSS 픽셀 한 변, `density`는 화면 배율이다. 그림 좌표 200을 거기에 맞춘다. */
export function paintFrame(
  canvas: HTMLCanvasElement,
  frame: ReplayFrame,
  palette: Palette,
  { size, density }: { readonly size: number; readonly density: number }
): void {
  const pixels = Math.round(size * density);
  if (canvas.width !== pixels) {
    canvas.width = pixels;
    canvas.height = pixels;
  }
  const context = canvas.getContext('2d');
  if (context === null) return;
  const scale = pixels / 200;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, 200, 200);

  if (frame.belowFloorOpacity > 0) {
    context.globalAlpha = frame.belowFloorOpacity;
    context.fillStyle = palette.plain('below-floor');
    context.fillRect(0, FLOOR_Y, 200, 200 - FLOOR_Y);
  }
  if (frame.faceOpacity > 0) {
    context.globalAlpha = frame.faceOpacity;
    context.fillStyle = palette.plain('face');
    context.beginPath();
    context.arc(100, 100, FACE_RADIUS, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
  for (const { x, y, width, height, radius, rotation, from, to, blend } of frame.boxes) {
    context.save();
    context.translate(x, y);
    if (rotation !== 0) context.rotate((rotation * Math.PI) / 180);
    context.fillStyle = palette.blended(from, to, blend);
    context.beginPath();
    context.roundRect(-width / 2, -height / 2, width, height, radius);
    context.fill();
    context.restore();
  }
  if (frame.floor !== null && frame.floor.opacity > 0) {
    const { length, opacity } = frame.floor;
    context.globalAlpha = opacity;
    context.strokeStyle = palette.plain('floor');
    context.lineCap = 'butt';
    context.lineWidth = 1.6;
    context.beginPath();
    context.moveTo(0, FLOOR_Y);
    context.lineTo(length, FLOOR_Y);
    context.stroke();
  }
  if (frame.hands !== null && frame.hands.opacity > 0) {
    paintHands(context, frame.hands, palette.plain('hand'));
  }
  const small = size < SMALL_WINDOW;
  // 작은 창에서도 글자가 15px 아래로 내려가지 않는다.
  const fontSize = Math.max(3000 / size, 8.52);
  for (const { text, x, y, opacity, weight, tone, align, smallX } of frame.texts) {
    const left = small ? smallX : x;
    if (opacity <= 0 || left === null) continue;
    context.globalAlpha = opacity;
    context.fillStyle = palette.plain(tone);
    context.font = `${weight} ${fontSize}px ${palette.fontFamily}`;
    context.textAlign = align;
    context.fillText(text, left, y);
  }
  context.globalAlpha = 1;
}
