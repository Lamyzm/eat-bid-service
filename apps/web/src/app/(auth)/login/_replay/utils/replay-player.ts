/**
 * @module 책임: 그림을 시간에 따라 이어 그리는 재생기 하나를 소유한다 — 첫 장면부터 돌고, 장면이 다 그려져 쉬는 동안에는 다시 칠하지 않으며, 붙들거나
 * 탭이 가려지거나 그림이 화면 밖으로 나가면 그 자리에 멈춘다. 첫 화면이 이 코드를 기다리지 않도록 훅이 따로 받아 온다.
 */
import type { ElapsedMilliseconds } from '@eatbid/domain';

import { kstTimeOf } from '@/shared/lib/instant-clock';

import { ENTRY, advance, isSettled, nextScene, rest, secondsLeft, startOf } from './replay-clock';
import { replayFrame } from './replay-frame';
import { paintFrame, readPalette } from './replay-paint';
import { isNamed, isPickable } from './replay-panels';
import { arrange, type Places, type ReplayRoom } from './replay-places';
import type { HandAngles, ReplayFrame, ReplayTime, SceneIndex } from './replay-shapes';

/** 그림이 화면의 절반을 넘어, 이보다 촘촘히 칠하면 보이는 차이 없이 느려지기만 한다. */
const HIGHEST_DENSITY = 2;

interface ReplayMoment extends ReplayFrame {
  /** 그림이 쉬는 동안 장면 막대가 혼자 끝까지 갈 초다. 0이면 막대도 지금 자리에 선다. */
  readonly barRunsFor: number;
}

export interface ReplayPlayer {
  /** 고른 장면으로 가고, 받았는지를 돌려준다. 칸의 이름이 보이기 전에 누른 것은 받지 않는다. 이름만 나오고 칸이 아직 서는 중이면 다 서자마자 간다. */
  readonly showScene: (scene: SceneIndex) => boolean;
  readonly hold: (held: boolean) => void;
  /** 거두고, 어디까지 갔는지 돌려준다. 다른 화면에 다녀오면 그 자리에서 이어 간다. */
  readonly stop: () => ReplayTime;
}

/** 한국 시각의 바늘 각도다. 기기의 시간대와 상관없이 개찰이 열리는 시각과 같은 시계를 보인다. */
export function handAnglesAt(milliseconds: number): HandAngles {
  const { hour, minute } = kstTimeOf(milliseconds);
  return { hour: ((hour % 12) + minute / 60) * 30, minute: minute * 6 };
}

export function startReplay(
  canvas: HTMLCanvasElement,
  {
    from,
    measure,
    held: startHeld,
    onFrame
  }: {
    /** 전에 떠난 자리다. 없으면 처음 들어온 것이라 로고에서 시작한다. */
    readonly from: ReplayTime | null;
    /** 지금 화면에서 칸 셋의 자리를 잰다. 그림이 숨어 있어 잴 수 없으면 null이다. */
    readonly measure: () => ReplayRoom | null;
    /** 재생기를 받기 전부터 마우스나 키보드 초점이 와 있었는지다. */
    readonly held: boolean;
    readonly onFrame: (moment: ReplayMoment) => void;
  }
): ReplayPlayer {
  const palette = readPalette(canvas);
  let time = from ?? ENTRY;
  let held = startHeld;
  let visible = true;
  let places: Places | null = null;
  let previous = 0;
  let request = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** 쉬기 시작한 때다. 쉬지 않으면 null이다. */
  let restedAt: number | null = null;
  /** 칸이 다 서기 전에 고른 장면이다. */
  let picked: SceneIndex | null = null;

  const draw = (barRunsFor = 0) => {
    if (places === null) return;
    const now = handAnglesAt(performance.timeOrigin + performance.now());
    const frame = replayFrame(time, now, places);
    const density = Math.min(HIGHEST_DENSITY, Math.max(1, window.devicePixelRatio));
    const { width, height } = places.room;
    paintFrame(canvas, frame, palette, { width, height, density });
    onFrame({ ...frame, barRunsFor });
  };
  const tick = (now: number) => {
    time = advance(time, previous === 0 ? 0 : (now - previous) / 1000);
    previous = now;
    if (picked !== null && isPickable(time)) {
      time = startOf(picked, time);
      picked = null;
    }
    if (isSettled(time)) {
      run();
      return;
    }
    draw();
    request = requestAnimationFrame(tick);
  };
  const halt = () => {
    cancelAnimationFrame(request);
    clearTimeout(timer);
    previous = 0;
    if (restedAt !== null) time = rest(time, (performance.now() - restedAt) / 1000);
    restedAt = null;
  };
  /** 지금 시각에서 이어 간다. 움직이는 동안만 순간마다 칠하고, 다 그려졌으면 한 번 칠한 뒤 장면이 끝날 때까지 쉰다. */
  const run = () => {
    halt();
    if (places === null) return;
    const playing = visible && !document.hidden;
    if (!isSettled(time)) {
      if (playing) request = requestAnimationFrame(tick);
      return;
    }
    if (held || !playing) {
      draw();
      return;
    }
    const left = secondsLeft(time);
    draw(left);
    restedAt = performance.now();
    wakeAfter(Math.ceil(left * 1000) as ElapsedMilliseconds);
  };
  const wakeAfter = (rested: ElapsedMilliseconds) => {
    timer = setTimeout(() => {
      restedAt = null;
      time = nextScene(time);
      run();
    }, rested);
  };

  const resized = new ResizeObserver(() => {
    const room = measure();
    places = room === null ? null : arrange(room);
    if (places === null) return;
    // 크기가 바뀐 canvas는 비어 있어 바로 칠한다. 다 그려진 장면은 `run`이 칠한다.
    if (!isSettled(time)) draw();
    run();
  });
  const seen = new IntersectionObserver((entries) => {
    // 밀린 알림이 여럿이면 마지막이 지금이다.
    visible = entries.at(-1)?.isIntersecting ?? true;
    run();
  });
  resized.observe(canvas);
  seen.observe(canvas);
  document.addEventListener('visibilitychange', run);

  return {
    showScene: (scene) => {
      if (!isNamed(time) || scene === time.scene) return false;
      if (!isPickable(time)) {
        picked = scene;
        return true;
      }
      halt();
      time = startOf(scene, time);
      run();
      return true;
    },
    hold: (next) => {
      if (held === next) return;
      held = next;
      // 움직이는 중이면 다 그려질 때까지 그대로 간다.
      if (isSettled(time)) run();
    },
    stop: () => {
      halt();
      document.removeEventListener('visibilitychange', run);
      resized.disconnect();
      seen.disconnect();
      return time;
    }
  };
}
