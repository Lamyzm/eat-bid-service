/**
 * @module 책임: 점 여러 개를 canvas 한 장에 그려 앞자리에서 새 자리로 옮긴다. 점은 커지고 줄어드는 칸에 실려 가며, 칸이 지금 어디 있는지와 점이 어디로
 * 가는지는 부르는 쪽(`tile-dots.tsx`)이 알려 준다. 점마다 문서 요소를 두면 수백 개가 프레임마다 스타일을 새로 셈하므로, 나는 동안에만 canvas를 세우고
 * 내려앉으면 걷는다(#1289).
 */
import type { ElapsedMilliseconds } from '@eatbid/domain';

import { SETTLE_CURVE } from '@/shared/lib/settle-curve';
import { dotFlightTime } from '@/shared/lib/time-policy';
import { cancelFrame, cubicBezier, frame } from '@/shared/ui/motion';

/** 화면 왼쪽 위에서 잰 네모다. */
export interface Frame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Dot extends Frame {
  readonly radius: number;
  readonly color: string;
  /** 떠나는 차례다. 0이 맨 먼저, 1이 맨 나중이다. */
  readonly turn: number;
}

/** 점들과, 그 자리를 쟀을 때 점을 실은 칸의 네모다. */
export interface DotScene {
  readonly dots: readonly Dot[];
  readonly frame: Frame;
}

export type DotPlace =
  | {
      readonly kind: 'dots';
      readonly dots: readonly Dot[];
      /** 점이 내려앉을 그림의 요소다. 나는 동안 문서에서 빠지면(달을 옮김) 갈 곳이 사라진 것이라 멈춘다. */
      readonly anchor: Element;
    }
  /** 그림이 아직 서지 않았다(펼친 내용을 받는 중). */
  | { readonly kind: 'waiting' }
  /** 이번에는 이어질 자리가 없다. */
  | { readonly kind: 'none' };

interface FlightPlan {
  readonly from: DotScene;
  /** 칸이 다 옮긴 뒤의 네모다. `findPlace`의 점은 이 칸에서 잰 자리다. */
  readonly rest: Frame;
  /** 지금 보이는 칸의 네모다. */
  readonly frameNow: () => Frame;
  readonly findPlace: () => DotPlace;
  /** 길이 휘는 쪽이다. 돌아올 때 반대쪽을 주면 갈 때의 길을 그대로 되짚는다. */
  readonly bend: 1 | -1;
  /** 다 내려앉았거나 멈췄을 때 한 번 부른다. */
  readonly onEnd: () => void;
}

export interface DotFlight {
  /** 지금 보이는 자리다. 도중에 되돌릴 때 여기서 이어 간다. */
  readonly now: () => readonly Dot[];
  readonly stop: () => void;
}

const settle = cubicBezier(...SETTLE_CURVE);
const TRAVEL: ElapsedMilliseconds = dotFlightTime.travel;
const STAGGER: ElapsedMilliseconds = dotFlightTime.stagger;
const WAIT: ElapsedMilliseconds = dotFlightTime.wait;
/** 곧은 길에서 가장 멀어지는 거리가 길이의 이만큼이다. 점끼리 한 줄로 겹쳐 가지 않고 갈래가 보인다. */
const ARC = 0.08;
const DENSEST = 2;

const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** 칸 안에서의 비율 자리를 지키며 칸을 따라 옮긴다. 칸이 줄어드는 동안에도 점이 칸 밖으로 나가 옆 칸 위에 뜨지 않는다. */
function carry(dot: Dot, before: Frame, after: Frame): Dot {
  const x = after.x + ((dot.x + dot.width / 2 - before.x) * after.width) / before.width;
  const y = after.y + ((dot.y + dot.height / 2 - before.y) * after.height) / before.height;
  return { ...dot, x: x - dot.width / 2, y: y - dot.height / 2 };
}

/** 휘어 가던 점이 칸의 가장자리에 닿으면 그 안쪽을 타고 간다. */
function kept(dot: Dot, { x, y, width, height }: Frame): Dot {
  return {
    ...dot,
    x: Math.min(Math.max(dot.x, x), x + width - dot.width),
    y: Math.min(Math.max(dot.y, y), y + height - dot.height)
  };
}

/** 갈 곳을 기다리는 동안의 칸이다. 크기는 두고 왼쪽 위만 따라가 그림이 늘어나지 않는다. */
const unstretched = ({ width, height }: Frame, { x, y }: Frame): Frame => ({ x, y, width, height });

function between(from: Dot, to: Dot, share: number, bend: 1 | -1): Dot {
  if (share >= 1) return to;
  const lift = Math.sin(Math.PI * share) * ARC * bend;
  return {
    x: mix(from.x, to.x, share) - (to.y - from.y) * lift,
    y: mix(from.y, to.y, share) + (to.x - from.x) * lift,
    width: mix(from.width, to.width, share),
    height: mix(from.height, to.height, share),
    radius: mix(from.radius, to.radius, share),
    color: to.color,
    turn: to.turn
  };
}

/** 점이 지나는 자리를 모두 덮는 네모다. 창 전체를 덮으면 큰 모니터에서 그릴 면이 몇 배가 된다. */
function reach(dots: readonly Dot[]): Frame {
  const left = Math.min(...dots.map(({ x }) => x));
  const top = Math.min(...dots.map(({ y }) => y));
  const right = Math.max(...dots.map(({ x, width }) => x + width));
  const bottom = Math.max(...dots.map(({ y, height }) => y + height));
  const room = Math.hypot(right - left, bottom - top) * ARC;
  return {
    x: Math.floor(left - room),
    y: Math.floor(top - room),
    width: Math.ceil(right - left + room * 2),
    height: Math.ceil(bottom - top + room * 2)
  };
}

function createPaper() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset['slot'] = 'dot-flight';
  const pen = canvas.getContext('2d');
  let area: Frame = { x: 0, y: 0, width: 0, height: 0 };
  return {
    canvas,
    lay(dots: readonly Dot[]) {
      area = reach(dots);
      const density = Math.min(window.devicePixelRatio, DENSEST);
      canvas.width = area.width * density;
      canvas.height = area.height * density;
      Object.assign(canvas.style, {
        left: `${area.x}px`,
        top: `${area.y}px`,
        width: `${area.width}px`,
        height: `${area.height}px`
      });
      pen?.setTransform(density, 0, 0, density, -area.x * density, -area.y * density);
    },
    draw(dots: readonly Dot[]) {
      if (pen === null) return;
      pen.clearRect(area.x, area.y, area.width, area.height);
      // 색마다 한 번에 칠한다. 점은 색끼리 이어진 차례로 온다.
      for (let index = 0; index < dots.length; ) {
        const { color } = dots[index]!;
        pen.beginPath();
        for (let dot = dots[index]; dot?.color === color; dot = dots[(index += 1)])
          pen.roundRect(dot.x, dot.y, dot.width, dot.height, dot.radius);
        pen.fillStyle = color;
        pen.fill();
      }
    }
  };
}

export function flyDots({ from, rest, frameNow, findPlace, bend, onEnd }: FlightPlan): DotFlight {
  const paper = createPaper();
  let start = from;
  let place: DotPlace = { kind: 'waiting' };
  let shown = from.dots;
  // 시계는 브라우저의 애니메이션이다. 첫 그림이 나온 프레임부터 가므로 화면을 세우느라 늦어도 앞부분이 잘리지 않고, 재생 속도도 함께 따른다.
  let clock = paper.canvas.animate(null, WAIT);

  const stop = () => {
    cancelFrame(look);
    cancelFrame(stop);
    window.removeEventListener('resize', stop);
    window.removeEventListener('scroll', stop);
    clock.cancel();
    paper.canvas.remove();
    onEnd();
  };

  const depart = (dots: readonly Dot[], tile: Frame) => {
    start = { dots: shown, frame: tile };
    paper.lay([
      ...shown,
      ...dots,
      ...shown.map((dot) => carry(dot, tile, rest)),
      ...dots.map((dot) => carry(dot, rest, tile))
    ]);
    clock.cancel();
    clock = paper.canvas.animate(null, TRAVEL + STAGGER);
  };

  const look = () => {
    const tile = frameNow();
    if (place.kind === 'waiting') {
      const held = unstretched(from.frame, tile);
      shown = from.dots.map((dot) => carry(dot, from.frame, held));
      place = findPlace();
      if (place.kind === 'dots') depart(place.dots, tile);
    }
    const isOver = clock.playState === 'finished';
    if (place.kind === 'none' || (place.kind === 'waiting' && isOver)) {
      stop();
      return;
    }
    if (place.kind === 'dots') {
      if (!place.anchor.isConnected) {
        stop();
        return;
      }
      const elapsed = Number(clock.currentTime ?? 0);
      shown = place.dots.map((to, index) => {
        const share = Math.min(1, Math.max(0, (elapsed - to.turn * STAGGER) / TRAVEL));
        return kept(
          between(
            carry(start.dots[index]!, start.frame, tile),
            carry(to, rest, tile),
            settle(share),
            bend
          ),
          tile
        );
      });
    }
    paper.draw(shown);
    // Motion이 이 프레임의 칸을 옮긴 다음에 그린다. 먼저 그리면 점이 늘 한 프레임 전의 칸을 따라가 빠르게 줄어드는 칸 밖으로 삐져나온다.
    // 제자리에 선 점은 한 프레임 보인 뒤에 걷는다. 그림으로 바뀌는 순간이 눈에 띄지 않는다.
    frame.postRender(isOver ? stop : look);
  };

  document.body.append(paper.canvas);
  // 잰 자리가 달라지는 일이 생기면 새 자리로 이어 가지 않고 바로 내려앉힌다.
  window.addEventListener('resize', stop);
  window.addEventListener('scroll', stop);
  const held = unstretched(from.frame, rest);
  paper.lay([...from.dots, ...from.dots.map((dot) => carry(dot, from.frame, held))]);
  look();
  return { now: () => shown, stop };
}
