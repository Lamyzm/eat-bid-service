/**
 * @module 책임: 대본의 차례와 답을 위아래로 옮기거나, 빼거나, 더한 뒤 초점과 화면의 자리를 이어 준다. 옮긴 항목이 누르던 단추 밑에 남아 이어 누를 수
 * 있다(#1693).
 */
'use client';

import { useRef } from 'react';
import { flushSync } from 'react-dom';

export type MoveDirection = 'up' | 'down';

interface ItemChanges {
  readonly move: (from: number, to: number) => void;
  readonly remove: (index: number) => void;
  readonly add: () => void;
}

export function useItemMoves({ move, remove, add }: ItemChanges) {
  const list = useRef<HTMLElement>(null);
  const find = (selector: string) => list.current?.querySelector<HTMLElement>(selector) ?? null;
  return {
    list,
    moveItem: (index: number, direction: MoveDirection) => {
      const to = index + (direction === 'up' ? -1 : 1);
      const button = (at: number) => find(`[data-item="${at}"] [data-move="${direction}"]`);
      const top = (at: number) => button(at)?.getBoundingClientRect().top ?? 0;
      const from = top(index);
      flushSync(() => move(index, to));
      window.scrollBy({ top: top(to) - from, behavior: 'instant' });
      button(to)?.focus({ preventScroll: true });
    },
    removeItem: (index: number) => {
      flushSync(() => remove(index));
      // 누르던 단추가 사라진다. 이어 누른 Enter가 다음 항목까지 빼지 않게 더하기 단추로 옮긴다.
      find('[data-add]')?.focus({ preventScroll: true });
    },
    addItem: () => {
      flushSync(add);
      find('[data-item]:last-of-type input')?.focus();
    }
  };
}
