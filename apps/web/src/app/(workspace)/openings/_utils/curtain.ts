/** @module 책임: 하루 그림의 줄이나 표의 행에서 다시 보기가 넓어지기 시작하는 자리를 정한 꼴로 넘긴다. 두 그림이 서로의 속을 모르고도 이어진다. */
import type { Rect } from './brush';

export interface Curtain {
  readonly lane: Rect & { readonly radius: number };
  /** 하루 그림에서 여닫을 때 그 줄에 서 있는 표시와 그림이다. 표의 행에서 여닫으면 null이다. */
  readonly day: DayLane | null;
}

export interface DayLane {
  readonly heightOf: (percent: number) => number;
  /** @param turn 넣은 차례(0부터)다. */
  readonly acrossOf: (turn: number, count: number) => number;
  /** 다른 업체의 표시 하나의 크기다. */
  readonly mark: { readonly width: number; readonly height: number };
  /** 글을 뺀 그림이다. 무대가 넓어지는 만큼 줄의 양쪽으로 밀려난다. */
  readonly layers: readonly CanvasImageSource[];
  /** 글까지 있는 지금 그림이다. */
  readonly whole: CanvasImageSource;
}
