/** @module 책임: 공고 하나에서 넣었으면 낙찰인 자리 — 하한부터 낙찰값까지 — 를 정하고 값 하나가 그 안인지 판정한다. 그림의 띠와 글이 이 하나를 함께 쓴다. */
import type { Rate } from './rate';

export interface WinningRoom {
  readonly floor: Rate;
  readonly won: Rate;
}

/** 하한이나 낙찰값을 모르면 자리도 모른다. */
export function winningRoomOf(floor: Rate | null, won: Rate | null): WinningRoom | null {
  return floor === null || won === null || won.at < floor.at ? null : { floor, won };
}

/** 하한과 같은 값은 들고, 낙찰값과 같은 값은 들지 않는다. */
export function winsIn(room: WinningRoom | null, rate: Rate): boolean {
  return room !== null && rate.at >= room.floor.at && rate.at < room.won.at;
}
