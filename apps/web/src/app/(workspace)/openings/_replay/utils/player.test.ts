import { describe, expect, test } from 'bun:test';

import { Player } from './player';
import { timelineOf } from './timeline';

const timeline = timelineOf({ bidCount: 24, withDraw: true, awarded: true });

function run(player: Player, until: () => boolean): number {
  let passed = 0;
  while (!until() && passed < 60_000) {
    player.advance(16);
    passed += 16;
  }
  return passed;
}

describe('재생', () => {
  test('결과 장면에서 열면 끝에 멈춰 있고, 링크로 열면 처음부터 재생한다', () => {
    const rested = new Player(timeline, { fromStart: false });
    expect([rested.time, rested.playing, rested.ended]).toEqual([timeline.end, false, true]);
    const linked = new Player(timeline, { fromStart: true });
    expect([linked.time, linked.playing, linked.ended]).toEqual([0, true, false]);
    expect(run(linked, () => linked.ended)).toBeCloseTo(timeline.end, -2);
  });

  test('끝에서 누르면 잠깐 거슬러 간 뒤 처음부터 재생하고, 재생하는 동안 누르면 멈춘다', () => {
    const player = new Player(timeline, { fromStart: false });
    player.toggle();
    expect(player.playing).toBe(true);
    expect(run(player, () => player.time === 0)).toBeLessThan(700);
    expect(player.playing).toBe(true);
    player.advance(500);
    player.toggle();
    expect([player.time, player.playing, player.moving]).toEqual([500, false, false]);
    player.advance(500);
    expect(player.time).toBe(500);
    player.toggle();
    player.advance(100);
    expect(player.time).toBe(600);
  });

  test('단계를 누르면 그 단계의 끝 장면에서 멈추고, 가는 동안에도 누른 단계가 지금 단계다', () => {
    const player = new Player(timeline, { fromStart: false });
    const draw = timeline.stages[1]!;
    player.seek(draw);
    player.advance(16);
    expect(player.stage).toBe(draw);
    run(player, () => !player.moving);
    expect([player.time, player.playing]).toEqual([draw.end, false]);
    expect(player.stage).toBe(draw);
  });

  test('시각이 바뀔 때만 알린다', () => {
    const player = new Player(timeline, { fromStart: false });
    let told = 0;
    const leave = player.subscribe(() => {
      told += 1;
    });
    player.advance(16);
    expect(told).toBe(0);
    player.toggle();
    player.advance(16);
    expect(told).toBe(2);
    leave();
    player.advance(16);
    expect(told).toBe(2);
  });
});
