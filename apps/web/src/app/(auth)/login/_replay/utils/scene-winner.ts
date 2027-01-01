/**
 * @module 책임: 둘째 장면 — 시계 둘레의 막대가 투찰 값으로 줄 서고, 하한선이 그어진 뒤 낙찰 네모가 선 위에 내려앉는 그림 — 을 소유한다. 업체와 값은 모두 지어낸
 * 것이다.
 */
import { EXAMPLE_FLOOR } from './replay-data';
import {
  RAY_LENGTHS,
  RAY_START,
  RAY_TONES,
  RAY_WIDTH,
  SEAT_OF_GROUP,
  WINNER,
  groupAngle,
  toneOfSeat
} from './replay-layout';
import type { Places } from './replay-places';
import {
  box,
  during,
  easeIn,
  easeInOut,
  easeOut,
  mix,
  snap,
  type HandAngles,
  type Mark
} from './replay-shapes';
import { clockHands, facePlate } from './scene-opening';

/** 하한선은 칸의 폭을 다 지난다. `length`는 왼쪽부터 그어진 몫(0~1)이다. */
function floorMarks({ room, row }: Places, length: number, opacity: number): Mark[] {
  const { x, y, width, height } = room.main;
  const thickness = Math.max(2, room.textSize / 8.5);
  return [
    {
      kind: 'band',
      x,
      y: row.floorY,
      width,
      height: y + height - row.floorY,
      tone: 'below-floor',
      opacity
    },
    {
      kind: 'band',
      x,
      y: row.floorY - 1,
      width: width * length,
      height: thickness,
      tone: 'floor',
      opacity
    }
  ];
}

/** 낙찰 네모의 이름과 하한선의 이름이다. */
function winnerLabels(
  { room, row, compact }: Places,
  { wonY, won, floor }: { readonly wonY: number; readonly won: number; readonly floor: number }
): Mark[] {
  const [x] = row.at(WINNER);
  return [
    {
      kind: 'label',
      text: '낙찰',
      x,
      y: wonY,
      size: row.winnerSize * 0.33,
      weight: 800,
      tone: 'on-won',
      align: 'center',
      opacity: won
    },
    {
      kind: 'label',
      text: `하한 ${EXAMPLE_FLOOR}`,
      x: x - row.winnerSize / 2,
      y: row.floorY + room.textSize * (compact ? 1.4 : 1.24),
      size: room.textSize,
      weight: 600,
      tone: 'note',
      align: 'left',
      opacity: floor
    }
  ];
}

/** `dropped`는 낙찰 네모가 하한선 위로 내려앉은 정도다. */
function bidBoxes(time: number, { dial, row }: Places, dropped: number) {
  const shrunk = easeOut(during(time, 0, 0.5));
  return RAY_LENGTHS.map((full, group) => {
    const seat = SEAT_OF_GROUP[group]!;
    const [seatX, seatY] = row.at(seat);
    const [x, y] = dial.at(mix(RAY_START + full / 2, 80, shrunk), groupAngle(group));
    const moved = easeInOut(during(time, 0.5 + seat * 0.013, 1 + seat * 0.013));
    if (moved <= 0) {
      return box({
        x,
        y,
        width: mix(RAY_WIDTH * dial.scale, row.size, shrunk),
        height: mix(full * dial.scale, row.size, shrunk),
        rotation: group * 15,
        from: RAY_TONES[group]!,
        to: 'bid',
        blend: shrunk
      });
    }
    // 네모는 90도마다 같은 모양이라 가까운 쪽으로만 돌려 세운다.
    const rotation = (((group * 15 + 45) % 90) - 45) * (1 - moved);
    if (seat === WINNER) {
      const size = mix(row.size, row.winnerSize, moved);
      return box({
        x: mix(x, seatX, moved),
        y: mix(mix(y, row.dropFrom, moved), seatY, dropped),
        width: size,
        height: size,
        rotation,
        from: 'bid',
        to: toneOfSeat(seat),
        blend: snap(moved)
      });
    }
    return box({
      x: mix(x, seatX, moved),
      y: mix(y, seatY, moved),
      width: row.size,
      height: row.size,
      rotation,
      from: 'bid',
      to: toneOfSeat(seat),
      blend: moved
    });
  });
}

/** `follows`는 개찰 장면의 시계를 이어받아 걷는지다. 다른 장면에서 건너왔으면 투찰 네모만 모인다. */
export function winnerScene(time: number, now: HandAngles, places: Places, follows: boolean) {
  const clock = follows ? 1 : 0;
  const lined = during(time, 0.95, 1.25);
  const dropped = easeIn(during(time, 1.25, 1.55));
  const [, seatY] = places.row.at(WINNER);
  const marks: readonly Mark[] = [
    ...floorMarks(places, easeOut(lined), lined),
    facePlate(places, clock, 1 - easeInOut(during(time, 0.05, 0.5))),
    ...bidBoxes(time, places, dropped),
    ...clockHands(places, now, clock * (1 - during(time, 0.05, 0.25))),
    ...winnerLabels(places, {
      wonY: mix(places.row.dropFrom, seatY, dropped),
      won: during(time, 0.95, 1.15),
      floor: during(time, 1.15, 1.4)
    })
  ];
  // 휴대폰에서는 낙찰 네모가 글 자리를 지나 떨어진다. 다 내려앉은 뒤에 글을 보여야 서로 가리지 않는다.
  return { marks, captioned: dropped === 1 };
}
