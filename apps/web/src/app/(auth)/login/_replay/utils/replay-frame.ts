/**
 * @module 책임: 시각(초)을 받으면 그 순간 그림에 있는 네모·선·바늘·글의 목록을 돌려주는 순수 함수 하나를 소유한다. 그리는 쪽(첫 HTML의 SVG와 이어
 * 그리는 canvas)이 둘이어도 모양이 갈라지지 않고, 어느 순간이든 그대로 시험하고 사진으로 찍을 수 있다.
 */
import {
  BID_ROW,
  BID_SIZE,
  DOT_ORDER,
  DOT_RAYS,
  DOT_SEATS,
  DOT_SIZE,
  GROUPS,
  MAP_PLACES,
  RAY_LENGTHS,
  RAY_START,
  RAY_TONES,
  RAY_WIDTH,
  SEAT_OF_GROUP,
  TURN,
  WINNER,
  WINNER_SIZE,
  onDial
} from './replay-layout';
import {
  box,
  during,
  easeIn,
  easeInOut,
  easeOut,
  floorLabel,
  mix,
  wonLabel,
  type HandAngles,
  type ReplayFrame,
  type SceneFrame,
  type SceneIndex
} from './replay-shapes';

/** 장면이 시작하는 초다. 개찰 시각 · 낙찰 순간 · 전국 투찰의 차례다. */
const SCENE_LENGTHS = [6, 6.6, 7.2] as const;
export const SCENE_STARTS = [0, SCENE_LENGTHS[0], SCENE_LENGTHS[0] + SCENE_LENGTHS[1]] as const;
export const REPLAY_SECONDS = SCENE_STARTS[2] + SCENE_LENGTHS[2];

/** 낙찰 네모가 떨어지기 시작하는 높이와, 값 글자가 네모 가운데보다 내려온 만큼이다(글자는 밑줄 기준으로 놓인다). */
const DROP_FROM = 24;
const WON_LABEL_DROP = 3.4;
const WON_SEAT_Y = BID_ROW[WINNER]![1];

const groupAngle = (group: number) => (group / GROUPS) * TURN;

function clockScene(time: number, now: HandAngles, intro: boolean): SceneFrame {
  const gathered = intro ? 1 : easeInOut(during(time, 0, 0.95));
  const boxes =
    gathered < 1
      ? MAP_PLACES.map((place, dot) => {
          const group = DOT_RAYS[dot]!;
          const lag = 0.25 * DOT_ORDER[dot]!;
          const moved = easeInOut(during(time, lag, 0.7 + lag));
          const [x, y] = onDial(46.5, groupAngle(group));
          return box({
            x: mix(place.x, x, moved),
            y: mix(place.y, y, moved),
            width: mix(DOT_SIZE, RAY_WIDTH, moved),
            height: mix(DOT_SIZE, 5, moved),
            from: place.tone,
            to: 'ray',
            blend: moved,
            rotation: moved * group * 15
          });
        })
      : RAY_LENGTHS.map((full, group) => {
          const grown = easeOut(during(time, 0.8 + group * 0.022, 1.35 + group * 0.022));
          const height = mix(5, full, grown);
          const [x, y] = onDial(RAY_START + height / 2, groupAngle(group));
          return box({
            x,
            y,
            width: RAY_WIDTH,
            height,
            radius: 2.7,
            rotation: group * 15,
            from: 'ray',
            to: RAY_TONES[group]!,
            blend: grown
          });
        });
  // 처음에는 바늘이 12시에서 지금 시각으로 간다. 서버는 보는 사람의 지금을 모르므로 첫 그림은 누구에게나 12시다.
  const turned = intro ? easeInOut(during(time, 0.7, 1.5)) : 1;
  return {
    boxes,
    hands: {
      hour: now.hour * turned,
      minute: now.minute * turned,
      opacity: intro ? 1 : during(time, 0.75, 1.05)
    },
    floor: null,
    faceOpacity: intro ? 1 : during(time, 0.45, 0.9),
    belowFloorOpacity: 0,
    texts: [
      {
        text: '11시',
        x: 78,
        y: 24,
        opacity: during(time, 1.5, 1.8),
        weight: 800,
        tone: 'ray-top',
        align: 'center',
        smallX: 87
      }
    ],
    captioned: intro || time > 0.95
  };
}

function winnerScene(time: number, now: HandAngles): SceneFrame {
  const sweep = easeInOut(during(time, 0.1, 0.8));
  const drop = easeIn(during(time, 1.6, 1.9));
  const boxes = RAY_LENGTHS.map((full, group) => {
    const seat = SEAT_OF_GROUP[group]!;
    const [seatX, seatY] = BID_ROW[seat]!;
    const shrunk = easeOut(during(time, 0, 0.5));
    const [x, y] = onDial(mix(RAY_START + full / 2, 80, shrunk), groupAngle(group));
    const moved = easeInOut(during(time, 0.85 + seat * 0.013, 1.35 + seat * 0.013));
    if (moved <= 0) {
      return box({
        x,
        y,
        width: mix(RAY_WIDTH, BID_SIZE, shrunk),
        height: mix(full, BID_SIZE, shrunk),
        rotation: group * 15,
        from: RAY_TONES[group]!,
        to: 'ray-top',
        blend: shrunk
      });
    }
    // 네모는 90도마다 같은 모양이라 가까운 쪽으로만 돌려 세운다.
    const rotation = (((group * 15 + 45) % 90) - 45) * (1 - moved);
    if (seat === WINNER) {
      const size = mix(BID_SIZE, WINNER_SIZE, moved);
      return box({
        x: mix(x, seatX, moved),
        y: mix(mix(y, DROP_FROM, moved), seatY, drop),
        width: size,
        height: size,
        rotation,
        from: 'ray-top',
        to: 'won',
        blend: moved
      });
    }
    return box({
      x: mix(x, seatX, moved),
      y: mix(y, seatY, moved),
      width: BID_SIZE,
      height: BID_SIZE,
      rotation,
      from: 'ray-top',
      to: seat < WINNER ? 'below' : 'bid',
      blend: moved
    });
  });
  const lined = during(time, 1.3, 1.6);
  return {
    boxes,
    // 바늘은 가장 붐비는 오전 11시로 간 뒤 사라진다. 시계 반대로 되돌아가지 않게 한 바퀴를 더한다.
    hands: {
      hour: mix(now.hour, now.hour > 330 ? 690 : 330, sweep),
      minute: mix(now.minute, 360 * Math.ceil((now.minute + 90) / 360), sweep),
      opacity: 1 - during(time, 0.95, 1.15)
    },
    floor: { length: 200 * easeOut(lined), opacity: 1 },
    faceOpacity: 1 - during(time, 0.25, 0.7),
    belowFloorOpacity: lined,
    texts: [
      wonLabel(mix(DROP_FROM, WON_SEAT_Y, drop) + WON_LABEL_DROP, during(time, 1.3, 1.5)),
      floorLabel(during(time, 1.5, 1.75))
    ],
    captioned: time > 1.55
  };
}

function nationScene(time: number): SceneFrame {
  const leaving = 1 - during(time, 0, 0.25);
  const boxes = MAP_PLACES.map((place, dot) => {
    const lag = DOT_ORDER[dot]!;
    const seat = DOT_SEATS[dot]!;
    const [seatX, seatY] = BID_ROW[seat]!;
    const moved = easeInOut(during(time, 0.1 + 0.3 * lag, 0.7 + 0.3 * lag));
    const size = mix(seat === WINNER ? WINNER_SIZE : BID_SIZE, DOT_SIZE, moved);
    return box({
      x: mix(seatX, place.x, moved),
      y: mix(seatY, place.y, moved),
      width: size,
      height: size,
      from: seat === WINNER ? 'won' : seat < WINNER ? 'below' : 'bid',
      to: place.tone,
      blend: moved
    });
  });
  return {
    boxes,
    hands: null,
    floor: { length: 200, opacity: leaving },
    faceOpacity: 0,
    belowFloorOpacity: leaving,
    texts: [wonLabel(WON_SEAT_Y + WON_LABEL_DROP, leaving), floorLabel(leaving)],
    captioned: time > 0.95
  };
}

export function sceneAt(time: number): SceneIndex {
  if (time < SCENE_STARTS[1]) return 0;
  return time < SCENE_STARTS[2] ? 1 : 2;
}

/**
 * 한 바퀴(19.8초) 안의 시각 `seconds`에 그릴 것이다. `intro`는 화면에 처음 들어왔을 때의 첫 장면으로, 앞 바퀴에서 이어받을 네모가 없어 시계에서
 * 바로 시작한다.
 */
export function replayFrame(seconds: number, now: HandAngles, intro: boolean): ReplayFrame {
  const time = ((seconds % REPLAY_SECONDS) + REPLAY_SECONDS) % REPLAY_SECONDS;
  const scene = sceneAt(time);
  const inScene = time - SCENE_STARTS[scene];
  const progress = inScene / SCENE_LENGTHS[scene];
  if (scene === 0) return { scene, progress, ...clockScene(inScene, now, intro) };
  if (scene === 1) return { scene, progress, ...winnerScene(inScene, now) };
  return { scene, progress, ...nationScene(inScene) };
}
