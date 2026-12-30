/**
 * @module 책임: 하루 그림에서 지금 돌고 있는 움직임 — 줄의 바뀜과 점이 옆으로 펴짐 — 을 기억하고, 장마다 그 진행을 알려 준다. 둘은 함께 돌 수 있다.
 */
import { fannedOut, progressOf, SETTLED, type ChangeKind, type Progress } from './change';
import type { Layout } from './layout';

export interface Change {
  readonly kind: ChangeKind;
  readonly before: Layout | null;
  /** 줄마다 떠나온 자리다. 앞 그림에 없던 공고는 null이다. */
  readonly from: readonly (number | null)[];
}

/** 그림 한 장이 그릴 순간이다. */
export interface Moment {
  readonly progress: Progress;
  /** 점이 넣은 순서대로 옆으로 펴진 정도다(0~1). */
  readonly spreadMix: number;
}

export const STILL: Moment = { progress: SETTLED, spreadMix: 1 };

export class Motion {
  #change: { readonly made: Change; frames: number; started: number } | null = null;
  #fan: { started: number | null } | null = null;

  /** 다 바뀐 장에서는 null이다. */
  get change(): Change | null {
    return this.#change?.made ?? null;
  }

  get running(): boolean {
    return this.#change !== null || this.#fan !== null;
  }

  begin(change: Change): void {
    this.#change = { made: change, frames: 0, started: 0 };
    this.#fan = null;
  }

  /** 줄이 바뀌는 중이면 그 움직임은 그대로 둔다. */
  fanOut(): void {
    this.#fan = { started: null };
  }

  stop(): void {
    this.#change = null;
    this.#fan = null;
  }

  /** @param count 그리는 공고 수다. */
  advance(now: number, count: number): Moment {
    return { progress: this.#changing(now, count), spreadMix: this.#fanning(now) };
  }

  #changing(now: number, count: number): Progress {
    const change = this.#change;
    if (change === null) return SETTLED;
    // 많은 날의 첫 장은 준비에 오래 걸려, 다 그린 다음 장부터 시간을 센다.
    if (change.frames < 2) change.started = now;
    change.frames += 1;
    const progress = progressOf(change.made.kind, now - change.started, count);
    if (progress.done) this.#change = null;
    return progress;
  }

  #fanning(now: number): number {
    if (this.#fan === null) return 1;
    this.#fan.started ??= now;
    const mix = fannedOut(now - this.#fan.started);
    if (mix >= 1) this.#fan = null;
    return mix;
  }
}
