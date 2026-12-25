/**
 * @module 책임: 무대의 재생기를 언제 새로 만들지 정한다. 공고나 재생할 단계가 달라지거나 처음부터 재생하라고 다시 시켰을 때만 만들고, 그 밖에는 보던 장면을
 * 지킨다.
 */
import { Player } from './player';
import type { Replay } from './replay-model';
import { timelineOf } from './timeline';

export interface HeldPlayer {
  readonly key: string;
  readonly takes: number;
  readonly player: Player;
}

/**
 * @param takes 처음부터 재생하라고 시킨 횟수다. 0이면 결과 장면을 연다. 닫으면 0으로 돌아가는데, 그때 무대에 남은 공고는 보던 장면 그대로 닫혀야 한다.
 * @returns 지킬 때는 받은 것을 그대로 돌려준다.
 */
export function heldPlayer(held: HeldPlayer | null, replay: Replay, takes: number): HeldPlayer {
  const story = {
    bidCount: replay.bids.length,
    withDraw: replay.draw !== null,
    awarded: replay.winner !== null
  };
  const key = [replay.auctionId, story.bidCount, story.withDraw, story.awarded].join();
  if (held?.key === key && takes <= held.takes) return held;
  return { key, takes, player: new Player(timelineOf(story), { fromStart: takes > 0 }) };
}
