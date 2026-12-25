/**
 * @module 책임: 재생의 시각과 상태 — 재생, 멈춤, 처음으로 돌아감, 단계로 건너뜀 — 를 갖고 지난 시간만큼 나아간다. 화면도 타이머도 모르며, 바뀌면 듣는 쪽에
 * 알린다.
 */
import { stageAt, type ReplayStage, type Timeline } from './timeline';

type Motion =
  | { readonly kind: 'still' }
  | { readonly kind: 'playing' }
  /** 처음부터 다시 보려고 앞 장면을 빠르게 거슬러 간다. */
  | { readonly kind: 'returning'; readonly speed: number }
  | { readonly kind: 'seeking'; readonly goal: number };

const STILL: Motion = { kind: 'still' };
const PLAYING: Motion = { kind: 'playing' };

const RETURN = 620;
/** 단계를 누르면 남은 거리의 일부씩 다가가 멈춘다. */
const SEEK = { ease: 110, close: 12 };

export class Player {
  readonly timeline: Timeline;
  readonly #listeners = new Set<() => void>();
  #time: number;
  #motion: Motion;

  constructor(timeline: Timeline, { fromStart }: { readonly fromStart: boolean }) {
    this.timeline = timeline;
    this.#time = fromStart ? 0 : timeline.end;
    this.#motion = fromStart ? PLAYING : STILL;
  }

  get time(): number {
    return this.#time;
  }

  /** 재생하는 중이다. 처음으로 돌아가는 동안도 재생이다. */
  get playing(): boolean {
    return this.#motion.kind === 'playing' || this.#motion.kind === 'returning';
  }

  get moving(): boolean {
    return this.#motion.kind !== 'still';
  }

  get ended(): boolean {
    return !this.moving && this.#time >= this.timeline.end;
  }

  /** 지금 단계다. 단계를 누른 뒤에는 도착하기 전에도 누른 단계다. */
  get stage(): ReplayStage {
    return stageAt(this.timeline, this.#motion.kind === 'seeking' ? this.#motion.goal : this.#time);
  }

  /** 재생하고 있으면 멈추고, 끝 장면이면 처음부터 다시 재생한다. */
  toggle(): void {
    if (this.playing) this.pause();
    else if (this.ended) this.#start({ kind: 'returning', speed: this.#time / RETURN });
    else this.#start(PLAYING);
  }

  pause(): void {
    this.#start(STILL);
  }

  /** 단계의 끝 장면으로 간다. */
  seek({ end }: ReplayStage): void {
    this.#start({ kind: 'seeking', goal: end });
  }

  advance(passed: number): void {
    const motion = this.#motion;
    switch (motion.kind) {
      case 'still':
        return;
      case 'playing':
        this.#time = Math.min(this.timeline.end, this.#time + passed);
        if (this.#time >= this.timeline.end) this.#motion = STILL;
        break;
      case 'returning':
        this.#time = Math.max(0, this.#time - passed * motion.speed);
        if (this.#time <= 0) this.#motion = PLAYING;
        break;
      case 'seeking': {
        this.#time += (motion.goal - this.#time) * Math.min(1, passed / SEEK.ease);
        if (Math.abs(motion.goal - this.#time) >= SEEK.close) break;
        this.#time = motion.goal;
        this.#motion = STILL;
      }
    }
    this.#tell();
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  #start(motion: Motion): void {
    this.#motion = motion;
    this.#tell();
  }

  #tell(): void {
    for (const listener of this.#listeners) listener();
  }
}
