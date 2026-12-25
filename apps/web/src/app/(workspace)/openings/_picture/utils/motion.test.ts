import { describe, expect, test } from 'bun:test';

import { Motion } from './motion';

const appear = { kind: 'appear', before: null, from: [] } as const;

describe('하루 그림의 움직임', () => {
  test('첫 장을 그리는 데 오래 걸려도 움직임은 처음부터 다 보인다', () => {
    const motion = new Motion();
    motion.begin(appear);
    expect(motion.advance(0, 10).progress.boxes).toBe(0);
    expect(motion.advance(900, 10).progress.boxes).toBe(0);
    expect(motion.advance(1_300, 10).progress.boxes).toBeGreaterThan(0);
    expect(motion.running).toBe(true);
    expect(motion.advance(3_000, 10).progress.done).toBe(true);
    expect(motion.running).toBe(false);
  });

  test('명단이 나타나는 도중에 와도 나타나던 움직임은 이어진다', () => {
    const motion = new Motion();
    motion.begin(appear);
    motion.advance(0, 10);
    motion.advance(10, 10);
    motion.fanOut();
    expect(motion.advance(400, 10).spreadMix).toBe(0);
    const later = motion.advance(900, 10);
    expect(later.spreadMix).toBe(1);
    expect(later.progress.done).toBe(false);
    expect(motion.change).toBe(appear);
  });
});
