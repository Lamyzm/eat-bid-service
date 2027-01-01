import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';

import { handAnglesAt, startReplay } from './replay-player';
import type { ReplayTime } from './replay-shapes';
import { WIDE_ROOM } from '@/app/(auth)/login/__fixtures__/replay-rooms';
import { inScene } from '@/app/(auth)/login/__fixtures__/replay-times';

describe('로그인 그림의 시곗바늘', () => {
  test('기기의 시간대와 상관없이 한국 시각을 가리킨다', () => {
    // 2026-12-25T02:30:00Z는 한국 시각 오전 11시 30분이다.
    expect(handAnglesAt(1_798_165_800_000)).toEqual({ hour: 345, minute: 180 });
  });
});

describe('로그인 그림의 재생과 멈춤', () => {
  const before = {
    ResizeObserver: globalThis.ResizeObserver,
    IntersectionObserver: globalThis.IntersectionObserver
  };
  let waiting: Map<number, FrameRequestCallback>;
  /** 그림이 숨어 있으면 잴 자리가 없다. */
  let room: typeof WIDE_ROOM | null;
  let resize: () => void;
  let see: (visible: boolean) => void;
  let disconnected: number;
  let spies: { mockRestore: () => void }[];
  let clock: number;
  let alarm: { readonly after: number; readonly ring: () => void } | null;
  let hidden: boolean;

  beforeEach(() => {
    waiting = new Map();
    disconnected = 0;
    clock = 0;
    alarm = null;
    hidden = false;
    room = WIDE_ROOM;
    let last = 0;
    spies = [
      spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
        waiting.set(++last, callback);
        return last;
      }),
      spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => {
        waiting.delete(id);
      }),
      spyOn(performance, 'now').mockImplementation(() => clock),
      spyOn(globalThis, 'setTimeout').mockImplementation(((ring: () => void, after: number) => {
        alarm = { ring, after };
        return 1;
      }) as never),
      spyOn(globalThis, 'clearTimeout').mockImplementation(() => {
        alarm = null;
      })
    ];
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    const observer = (connect: (callback: (entries: never[]) => void) => void) =>
      class {
        constructor(callback: (entries: never[]) => void) {
          connect(callback);
        }
        observe() {}
        disconnect() {
          disconnected += 1;
        }
      };
    globalThis.ResizeObserver = observer((callback) => {
      resize = () => callback([]);
    }) as never;
    globalThis.IntersectionObserver = observer((callback) => {
      see = (isIntersecting) => callback([{ isIntersecting } as never]);
    }) as never;
  });

  afterEach(() => {
    for (const spy of spies) spy.mockRestore();
    Object.assign(globalThis, before);
    Reflect.deleteProperty(document, 'hidden');
  });

  function start(from: ReplayTime | null = inScene(1, 0)) {
    const canvas = document.createElement('canvas');
    canvas.getContext = () => null;
    const frames: number[] = [];
    const bars: number[] = [];
    const scenes: number[] = [];
    const captioned: boolean[] = [];
    const player = startReplay(canvas, {
      from,
      measure: () => room,
      held: false,
      onFrame: ({ progress, scene, barRunsFor, captioned: shown }) => {
        captioned.push(shown);
        frames.push(progress);
        scenes.push(scene);
        bars.push(barRunsFor);
      }
    });
    /** 브라우저가 다음 순간을 부른 것처럼, 기다리던 요청을 모두 한 번씩 부른다. */
    const pass = (now: number) => {
      const due = [...waiting.values()];
      waiting.clear();
      for (const callback of due) callback(now);
    };
    /** 장면이 다 그려져 쉴 때까지 순간을 부른다. */
    const settle = () => {
      while (waiting.size > 0) pass((clock += 16));
    };
    const hide = (next: boolean) => {
      hidden = next;
      document.dispatchEvent(new Event('visibilitychange'));
    };
    return { player, frames, bars, scenes, captioned, pass, settle, hide };
  }

  test('숨어 있어 자리를 잴 수 없으면 그리지 않고, 보이면 그때 그린다', () => {
    const { frames } = start();
    room = null;
    resize();
    expect(frames).toHaveLength(0);
    room = WIDE_ROOM;
    resize();
    expect(frames).toHaveLength(1);
  });

  test('칸의 자리를 알면 그리기 시작하고, 화면 밖으로 나가면 다음 순간을 부르지 않는다', () => {
    const { frames, pass } = start();
    expect(waiting.size).toBe(0);

    resize();
    pass(1000);
    pass(1016);
    expect(waiting.size).toBe(1);
    const drawn = frames.length;

    see(false);
    pass(1032);
    expect(waiting.size).toBe(0);
    expect(frames).toHaveLength(drawn);

    see(true);
    expect(waiting.size).toBe(1);
  });

  test('장면이 다 그려지면 다시 칠하지 않고 막대만 남은 시간을 가며, 끝나면 다음 장면으로 이어진다', () => {
    const { frames, bars, scenes, settle } = start();
    resize();
    settle();
    expect(alarm!.after).toBeCloseTo(4250, -2);
    expect(bars.at(-1)).toBeCloseTo(4.25, 1);
    const drawn = frames.length;
    clock += 3000;
    expect(frames).toHaveLength(drawn);

    alarm!.ring();
    settle();
    expect(scenes.at(-1)).toBe(2);
  });

  test('쉬는 동안 탭을 오래 떠났다 와도 떠난 자리에서 이어진다', () => {
    const { bars, frames, scenes, settle, hide } = start();
    resize();
    settle();
    clock += 1000;
    hide(true);
    expect(alarm).toBeNull();
    expect(bars.at(-1)).toBe(0);
    const left = frames.at(-1)!;

    clock += 600_000;
    hide(false);
    expect(scenes.at(-1)).toBe(1);
    expect(frames.at(-1)).toBe(left);
    expect(bars.at(-1)).toBeCloseTo(3.25, 1);
  });

  test('붙들면 쉬는 자리에 막대까지 멈추고, 놓으면 남은 만큼 이어 간다', () => {
    const { player, bars, settle } = start();
    resize();
    player.hold(true);
    settle();
    expect(alarm).toBeNull();
    expect(bars.at(-1)).toBe(0);

    clock += 60_000;
    player.hold(false);
    expect(bars.at(-1)).toBeCloseTo(4.25, 1);
  });

  test('칸이 펼쳐지는 중에 고른 장면은 다 펼쳐진 뒤에 이어져, 그리던 칸이 한 번에 사라지지 않는다', () => {
    const { player, scenes, pass, settle } = start();
    resize();
    pass((clock += 16));
    player.showScene(0);
    pass((clock += 16));
    expect(scenes.at(-1)).toBe(1);
    settle();
    expect(scenes.at(-1)).toBe(0);
  });

  test('다 그려져 쉬는 동안 고르면 바로 그 장면으로 간다', () => {
    const { player, scenes, pass, settle } = start();
    resize();
    settle();
    player.showScene(0);
    pass((clock += 16));
    expect(scenes.at(-1)).toBe(0);
  });

  test('다른 화면에 다녀오면 로고가 다시 나오지 않고 떠난 자리에서 이어진다', () => {
    const first = start(null);
    resize();
    expect(first.captioned.at(-1)).toBe(false);
    first.settle();
    const shown = first.frames.at(-1)!;

    const again = start(first.player.stop());
    resize();
    expect(again.frames[0]).toBeCloseTo(shown, 5);
    expect(again.captioned[0]).toBe(true);
  });

  test('화면을 떠나면 다음 순간과 관찰을 모두 거둔다', () => {
    const { player, pass, frames } = start();
    resize();
    pass(1000);
    const drawn = frames.length;

    player.stop();
    pass(1016);

    expect(waiting.size).toBe(0);
    expect(frames).toHaveLength(drawn);
    expect(disconnected).toBe(2);
  });
});
