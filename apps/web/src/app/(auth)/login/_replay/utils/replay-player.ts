/**
 * @module 책임: 그림을 시간에 따라 이어 그리는 재생기 하나를 소유한다 — 첫 장면부터 돌고, 장면이 다 그려져 쉬는 동안에는 다시 칠하지 않으며, 붙들거나
 * 탭이 가려지거나 창이 화면 밖으로 나가면 그 자리에 멈춘다. 첫 화면이 이 코드를 기다리지 않도록 훅이 따로 받아 온다.
 */
import type { ElapsedMilliseconds } from '@eatbid/domain';

import { kstTimeOf } from '@/shared/lib/instant-clock';

import { advance, isSettled, nextScene, rest, secondsLeft, startOf } from './replay-clock';
import { replayFrame } from './replay-frame';
import { paintFrame, readPalette } from './replay-paint';
import type { HandAngles, ReplayFrame, SceneIndex } from './replay-shapes';

const HIGHEST_DENSITY = 3;

export interface ReplayMoment extends ReplayFrame {
  /** 그림이 쉬는 동안 장면 막대가 혼자 끝까지 갈 초다. 0이면 막대도 지금 자리에 선다. */
  readonly barRunsFor: number;
}

export interface ReplayPlayer {
  readonly showScene: (scene: SceneIndex) => void;
  readonly hold: (held: boolean) => void;
  readonly stop: () => void;
}

/** 한국 시각의 바늘 각도다. 기기의 시간대와 상관없이 개찰이 열리는 시각과 같은 시계를 보인다. */
export function handAnglesAt(milliseconds: number): HandAngles {
  const { hour, minute } = kstTimeOf(milliseconds);
  return { hour: ((hour % 12) + minute / 60) * 30, minute: minute * 6 };
}

export function startReplay(
  canvas: HTMLCanvasElement,
  {
    startAt,
    held: startHeld,
    onFrame
  }: {
    /** 재생기를 받기 전에 고른 장면이다. 없으면 처음 들어온 첫 장면부터 돈다. */
    readonly startAt: SceneIndex | null;
    /** 재생기를 받기 전부터 마우스나 키보드 초점이 와 있었는지다. */
    readonly held: boolean;
    readonly onFrame: (moment: ReplayMoment) => void;
  }
): ReplayPlayer {
  const palette = readPalette(canvas);
  let time = startOf(startAt);
  let held = startHeld;
  let visible = true;
  let size = 0;
  let previous = 0;
  let request = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** 쉬기 시작한 때다. 쉬지 않으면 null이다. */
  let restedAt: number | null = null;

  const draw = (barRunsFor = 0) => {
    const now = handAnglesAt(performance.timeOrigin + performance.now());
    const frame = replayFrame(time.seconds, now, time.intro);
    const density = Math.min(HIGHEST_DENSITY, Math.max(1, window.devicePixelRatio));
    paintFrame(canvas, frame, palette, { size, density });
    onFrame({ ...frame, barRunsFor });
  };
  const tick = (now: number) => {
    time = advance(time, previous === 0 ? 0 : (now - previous) / 1000);
    previous = now;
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
    if (size === 0) return;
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

  const resized = new ResizeObserver(([entry]) => {
    if (entry === undefined) return;
    size = entry.contentRect.width;
    if (size === 0) return;
    // 크기가 바뀐 canvas는 비어 있어 바로 칠한다.
    draw();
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
      halt();
      time = startOf(scene);
      run();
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
    }
  };
}
