import { describe, expect, test } from 'bun:test';

import { rosterOf } from '@/app/(workspace)/openings/__fixtures__/auction-roster';
import { REPLAY_NOTICE } from '@/app/(workspace)/openings/__fixtures__/replay-notice';

import { heldPlayer } from './held-player';
import { replayOf } from './replay-model';

const replayWith = (...others: readonly number[]) =>
  replayOf({
    notice: REPLAY_NOTICE,
    roster: rosterOf([
      { name: '해들푸드', won: 9_050_000, awarded: true },
      ...others.map((won, index) => ({ name: `업체 ${index + 1}`, won }))
    ]),
    mine: null,
    businessOf: new Map()
  })!;

describe('무대의 재생기', () => {
  const replay = replayWith(9_052_000);

  test('링크로 들어왔으면 처음부터 재생하고, 하루 그림에서 열었으면 결과 장면이다', () => {
    expect(heldPlayer(null, replay, 1).player.playing).toBe(true);
    expect(heldPlayer(null, replay, 0).player.ended).toBe(true);
  });

  test('링크로 들어온 공고를 닫는 동안에는 보던 장면을 지킨다', () => {
    const held = heldPlayer(null, replay, 1);
    expect(heldPlayer(held, replay, 0)).toBe(held);
  });

  test('같은 공고를 처음부터 재생하라고 다시 시키면 새로 재생한다', () => {
    const held = heldPlayer(null, replay, 1);
    const again = heldPlayer(held, replay, 2);
    expect(again.player).not.toBe(held.player);
    expect(again.player.playing).toBe(true);
  });

  test('늦은 명단이 들어와 업체 수가 달라지면 새로 만든다', () => {
    const held = heldPlayer(null, replay, 0);
    expect(heldPlayer(held, replayWith(9_052_000, 9_060_000), 0)).not.toBe(held);
  });
});
