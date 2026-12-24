import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';

import { MovingRows } from './moving-rows';

const ROW = 40;
/** 자리에 들어가는 줄 수다. */
const FITS = 3;

const moves: string[] = [];
const looks: (() => void)[] = [];
/** 옮기는 도중의 줄이 제자리에서 얼마나 떨어져 있는가다. */
const away = new Map<string, number>();
const original = {
  animate: Element.prototype.animate,
  box: Element.prototype.getBoundingClientRect
};

const nameOf = (row: Element | null) => row?.lastElementChild?.textContent ?? '';

/** 넷째 줄부터 가려지고, 늘 보이는 줄이 가려질 차례면 그 위 줄을 대신 가린다(`rank.css`). */
function shownOf(rows: readonly Element[]) {
  const pinned = rows.slice(FITS).filter((row) => row.hasAttribute('data-pinned'));
  return [...rows.slice(0, FITS - pinned.length), ...pinned];
}

/** 줄마다 높이가 40인 목록이다. `li`는 제자리에 있고 그 속은 `away`만큼 떨어져 보인다. */
beforeEach(() => {
  moves.length = 0;
  looks.length = 0;
  away.clear();
  Element.prototype.animate = function animate(frames) {
    const { translate } = frames as unknown as { translate: readonly string[] };
    moves.push(`${this.textContent}: ${translate[0]}`);
    const move = {} as Animation;
    looks.push(() => move.onfinish?.(new Event('finish') as AnimationPlaybackEvent));
    return move;
  };
  Element.prototype.getBoundingClientRect = function box() {
    const row = this.closest('li');
    const line = shownOf([...(row?.parentElement?.children ?? [])]).indexOf(row!);
    if (line === -1) return new DOMRect();
    const moved = this === row ? 0 : (away.get(nameOf(row)) ?? 0);
    return new DOMRect(0, line * ROW + moved, 100, ROW);
  };
});
afterEach(() => {
  cleanup();
  Element.prototype.animate = original.animate;
  Element.prototype.getBoundingClientRect = original.box;
});

const rows = (names: string, pinned?: string) => (
  <MovingRows slot='rows'>
    {[...names].map((name) => (
      <li key={name} data-pinned={name === pinned || undefined}>
        <span>
          {name}
          <i data-slot='row-fill' />
        </span>
      </li>
    ))}
  </MovingRows>
);

/** 줄마다 깔아 둔 그림이다. */
const underlays = (container: Element) =>
  [...container.querySelectorAll('ul > li')].map((row) =>
    [...row.children].slice(0, -1).map((look) => look.textContent)
  );

describe('차례가 바뀌는 줄(moving-rows)', () => {
  test('자리를 바꾼 두 줄만 앞자리에서 옮겨 오고, 그동안 앞 줄의 그림을 깔아 둔다', () => {
    const { container, rerender } = render(rows('가나다'));
    rerender(rows('가나다'));
    expect(moves).toEqual([]);
    rerender(rows('나가다'));
    expect(moves).toEqual(['나: 0 40px', '가: 0 -40px']);
    expect(underlays(container)).toEqual([['가'], ['나'], []]);
    looks.forEach((finish) => finish());
    expect(underlays(container)).toEqual([[], [], []]);
  });

  test('새로 든 줄은 아래에서 올라온다', () => {
    const { rerender } = render(rows('가나'));
    rerender(rows('가다'));
    expect(moves).toEqual(['다: 0 40px']);
  });

  test('옮기는 도중에 차례가 또 바뀌면 보이던 자리에서 이어 가고, 제자리에 남은 줄은 가던 길을 마저 간다', () => {
    const { container, rerender } = render(rows('가나다'));
    rerender(rows('나가다'));
    away.set('나', 30).set('가', -30);
    moves.length = 0;
    rerender(rows('나다가'));
    expect(moves).toEqual(['다: 0 40px', '가: 0 -70px']);
    // 가운데에는 앞서 `나`의 그림이 깔려 있었고 `가`는 아직 거기 닿지 않았다.
    expect(underlays(container)).toEqual([['가'], ['나'], ['다']]);
  });

  test('거의 다 옮긴 줄이 또 바뀌면, 두 번 전의 줄이 아니라 방금 그 자리에 보이던 줄을 깔아 둔다', () => {
    const { container, rerender } = render(rows('가나다'));
    rerender(rows('나가다'));
    away.set('가', -10);
    rerender(rows('나다가'));
    expect(underlays(container)).toEqual([['가'], ['가'], ['다']]);
  });

  test('늘 보이는 내 줄이 가려진 자리에서 위로 올라오면, 밀려난 줄의 자리에도 앞 그림을 깔아 둔다', () => {
    const { container, rerender } = render(rows('가나다라마', '마'));
    rerender(rows('가마나다라', '마'));
    expect(moves).toEqual(['마: 0 40px', '나: 0 -40px']);
    expect(underlays(container).slice(0, 3)).toEqual([[], ['나'], ['마']]);
  });

  test('떨어진 두 줄이 자리를 바꿔도 사이의 줄은 움직이지 않고 막대도 다시 자라지 않는다', () => {
    const { container, rerender } = render(rows('가나다'));
    rerender(rows('다나가'));
    expect(moves).toEqual(['다: 0 80px', '가: 0 -80px']);
    const bars = [...container.querySelectorAll('ul > li > :last-child > i')];
    expect(bars.map((bar) => bar.hasAttribute('data-grown'))).toEqual([true, true, true]);
  });
});
