/**
 * @module 책임: `eaT에서 열기` 곁에 뜨는 말풍선의 갈래를 갖고, 단추의 할 일이 바뀐 뒤에도 그 말이 맞는지와 말풍선을 여닫는 단추인지를 판정한다(#1438).
 */
import type { OpenWay } from './open-way';

/** `added`는 확장을 더하고 돌아온 때, `failed`는 확장이 그 공고를 열지 못한 때다. 나머지는 누름의 갈래와 같은 이름이다. */
export type BubbleKind = 'install' | 'added' | 'front' | 'number' | 'failed';

export interface Bubble {
  readonly kind: BubbleKind;
  readonly open: boolean;
  readonly copied: boolean;
  /** 확장의 답은 1분 넘게 걸릴 수 있다. 그사이 사용자가 다른 일을 하고 있으면 초점을 가져오지 않고 알리기만 한다. */
  readonly quiet: boolean;
}

export const CLOSED_BUBBLE: Bubble = { kind: 'number', open: false, copied: false, quiet: false };

/** 확장을 더하라는 말은 단추의 할 일이 바뀌면 더 맞지 않는다. 확장이 생겼으면 더했다고 말하고, 다른 까닭이면 닫는다. */
export function bubbleNow(bubble: Bubble, way: OpenWay['kind']): Bubble {
  if (bubble.kind !== 'install' || way === 'install') return bubble;
  return way === 'notice' ? { ...bubble, kind: 'added' } : { ...bubble, open: false };
}

/**
 * 누르면 말풍선만 여닫는 단추인가다. 아니면 누를 때마다 eaT를 연다. 앞 누름의 말풍선(열지 못했다, 번호를 복사했다)이 떠 있어도 다시 누른 뜻은 닫으라는
 * 것이 아니라 열라는 것이다.
 */
export function opensBubbleOnly(way: OpenWay['kind']): boolean {
  return way === 'install' || way === 'number';
}
