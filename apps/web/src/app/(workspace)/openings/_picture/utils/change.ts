/**
 * @module 책임: 하루 그림이 바뀌는 방법 — 처음 나타남, 줄이 옮겨 감, 겹쳐 바뀜, 점이 옆으로 펴짐 — 의 길이와 그 순간의 진행을 정한다. 시각을 받아 셈만 하고 그리지
 * 않는다.
 */
import { dayPictureTime } from '@/shared/lib/time-policy';

import { CROWDED_NOTICES, type Appearance } from './paint-marks';

export type ChangeKind = 'appear' | 'move' | 'fade';

export interface Progress {
  readonly done: boolean;
  /** 줄과 눈금이 새 자리까지 간 정도다. */
  readonly position: number;
  readonly boxes: number;
  readonly text: number;
  readonly appearance: Appearance;
}

const { appear: APPEAR, move: MOVE, fade: FADE, fan: FAN } = dayPictureTime;
/** 줄이 이만큼 옮겨 간 뒤부터 글이 다시 나타난다. */
const TEXT_FROM = 0.6;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/**
 * 공고가 많은 날에는 점을 하나씩 옮기지 않고 앞 그림을 새 그림 위에서 지운다.
 *
 * @param before 앞 그림의 공고 수다. 앞 그림이 없으면 0이다.
 */
export function changeKind(before: number, after: number): ChangeKind {
  if (before === 0) return 'appear';
  return Math.max(before, after) > CROWDED_NOTICES ? 'fade' : 'move';
}

export const SETTLED: Progress = {
  done: true,
  position: 1,
  boxes: 1,
  text: 1,
  appearance: () => 1
};

/** @param count 그리는 공고 수다. 왼쪽 줄부터 차례로 나타난다. */
export function progressOf(kind: ChangeKind, elapsed: number, count: number): Progress {
  if (kind === 'appear') return appearing(elapsed - APPEAR.wait, count);
  if (kind === 'fade') {
    const share = clamp(elapsed / FADE.lasts);
    return { ...SETTLED, done: share >= 1, position: share };
  }
  const position = easeInOut(clamp(elapsed / MOVE.travel));
  return {
    done: elapsed >= MOVE.lasts,
    position,
    boxes: position,
    text: clamp((position - TEXT_FROM) / (1 - TEXT_FROM)),
    appearance: () => 1
  };
}

/** 명단이 온 뒤 점이 옆으로 펴진 정도다(0~1). */
export function fannedOut(elapsed: number): number {
  return 1 - (1 - clamp(elapsed / FAN.lasts)) ** 3;
}

function appearing(elapsed: number, count: number): Progress {
  return {
    done: elapsed >= APPEAR.lasts,
    position: 1,
    boxes: clamp(elapsed / APPEAR.boxes),
    text: clamp((elapsed - APPEAR.text) / APPEAR.textLasts),
    appearance: (index) => clamp((elapsed - (index / count) * APPEAR.lanes) / APPEAR.lane)
  };
}
