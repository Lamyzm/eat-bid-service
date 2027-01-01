/**
 * @module 책임: 첫 장면 — 네모가 시계 둘레로 모여 반 시간마다의 개찰 건수만큼 자라고, 바늘이 지금 한국 시각을 가리키는 그림 — 을 소유한다. 처음 들어왔을 때는 로고에서,
 * 그 뒤로는 어느 장면에서 오든 전국 지도에서 모인다.
 */
import { LOGO_PARTS } from './logo-shape';
import {
  DOTS,
  DOT_ORDER,
  DOT_RAYS,
  FACE_RADIUS,
  HOUR_HAND,
  MINUTE_HAND,
  PIN_RADIUS,
  RAY_LENGTHS,
  RAY_RADIUS,
  RAY_START,
  RAY_TONES,
  RAY_WIDTH,
  TURN,
  groupAngle
} from './replay-layout';
import type { Places } from './replay-places';
import { box, during, easeInOut, easeOut, mix, type HandAngles, type Mark } from './replay-shapes';

/** 네모가 시계 둘레에 모인 때의 막대 길이다. 여기서 제 길이로 자란다. */
const SHORTEST_RAY = 5;
const GATHERED_SECONDS = 0.95;

export function facePlate({ dial }: Places, opacity: number, scale = 1): Mark {
  return {
    kind: 'disc',
    x: dial.x,
    y: dial.y,
    radius: FACE_RADIUS * dial.scale * scale,
    tone: 'face',
    opacity
  };
}

export function clockHands({ dial }: Places, { hour, minute }: HandAngles, opacity: number) {
  const hand = (angle: number, { length, width }: typeof HOUR_HAND | typeof MINUTE_HAND): Mark => ({
    kind: 'hand',
    x: dial.x,
    y: dial.y,
    angle,
    length: length * dial.scale,
    width: width * dial.scale,
    opacity
  });
  const pin: Mark = {
    kind: 'disc',
    x: dial.x,
    y: dial.y,
    radius: PIN_RADIUS * dial.scale,
    tone: 'pin',
    opacity
  };
  return [hand(hour, HOUR_HAND), hand(minute, MINUTE_HAND), pin];
}

/** 첫 HTML의 로고와 같은 모양이다. */
function logoMarks({ logo }: Places): readonly Mark[] {
  return LOGO_PARTS.map(({ x, y, width, height, radius }) =>
    box({
      x: logo.left + (x + width / 2) * logo.cell,
      y: logo.top + (y + height / 2) * logo.cell,
      width: width * logo.cell,
      height: height * logo.cell,
      radius: radius * logo.cell,
      from: 'ray-top'
    })
  );
}

function gatheringRays(time: number, { dial, logo, map }: Places, fromLogo: boolean) {
  return DOTS.map((_, dot) => {
    const lag = 0.22 * DOT_ORDER[dot]!;
    const moved = easeInOut(during(time, lag, 0.7 + lag));
    const group = DOT_RAYS[dot]!;
    const [startX, startY] = fromLogo ? logo.at(dot) : map.at(dot);
    const startSize = fromLogo ? logo.cell * 1.03 : map.size;
    const [endX, endY] = dial.at(RAY_START + SHORTEST_RAY / 2, groupAngle(group));
    return box({
      x: mix(startX, endX, moved),
      y: mix(startY, endY, moved),
      width: mix(startSize, RAY_WIDTH * dial.scale, moved),
      height: mix(startSize, SHORTEST_RAY * dial.scale, moved),
      rotation: moved * group * 15,
      from: fromLogo ? 'ray-top' : 'ray-mid',
      to: 'ray',
      blend: moved,
      // 아직 움직이지 않은 네모는 이웃과 붙어 로고의 면을 이룬다.
      ...(fromLogo && moved === 0 ? { radius: 0 } : {})
    });
  });
}

function growingRays(time: number, { dial }: Places) {
  return RAY_LENGTHS.map((full, group) => {
    const grown = easeOut(during(time, 0.8 + group * 0.022, 1.35 + group * 0.022));
    const height = mix(SHORTEST_RAY, full, grown);
    const [x, y] = dial.at(RAY_START + height / 2, groupAngle(group));
    return box({
      x,
      y,
      width: RAY_WIDTH * dial.scale,
      height: height * dial.scale,
      radius: RAY_RADIUS * dial.scale,
      rotation: group * 15,
      from: 'ray',
      to: RAY_TONES[group]!,
      blend: grown
    });
  });
}

export function openingScene(time: number, now: HandAngles, places: Places, fromLogo: boolean) {
  if (fromLogo && time <= 0) return { marks: logoMarks(places), captioned: false };
  // 처음에는 바늘이 12시에서 지금 시각으로 간다.
  const turned = fromLogo ? easeInOut(during(time, 0.7, 1.5)) : 1;
  const [x, y] = places.dial.at(87, (337 / 360) * TURN);
  const { textSize } = places.room;
  const marks: readonly Mark[] = [
    facePlate(places, during(time, 0.35, 0.8)),
    ...(time < GATHERED_SECONDS
      ? gatheringRays(time, places, fromLogo)
      : growingRays(time, places)),
    ...clockHands(
      places,
      { hour: now.hour * turned, minute: now.minute * turned },
      during(time, 0.65, 0.95)
    ),
    {
      kind: 'label',
      text: '11시',
      x,
      y,
      size: textSize * (places.compact ? 1.07 : 1.41),
      weight: 800,
      tone: 'ray-top',
      align: 'left',
      opacity: during(time, 1.5, 1.8)
    }
  ];
  return { marks, captioned: time > 0.9 };
}
