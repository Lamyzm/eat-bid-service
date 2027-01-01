/**
 * @module 책임: 대본의 차례와 답을 위아래로 옮기거나, 빼거나, 더한 뒤 초점과 화면의 자리를 이어 준다. 옮긴 항목은 누르던 단추 밑에 남아 이어 누를 수 있고,
 * 잘못 뺀 항목은 뺀 자리에서 되돌릴 수 있다(#1693).
 */
'use client';

import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { useRepeatPress } from '@/app/(admin)/admin/firms/_hooks/use-repeat-press';

export type MoveDirection = 'up' | 'down';

interface ItemChanges {
  readonly move: (from: number, to: number) => void;
  /** 뺀 항목을 그 자리에 다시 넣는 함수를 돌려준다. */
  readonly remove: (index: number) => () => void;
  readonly add: () => void;
}

export interface Removed {
  readonly index: number;
  /** 뺄 때의 이름이다. */
  readonly name: string;
  readonly undo: () => void;
}

export function useItemMoves({ move, remove, add }: ItemChanges) {
  const list = useRef<HTMLElement>(null);
  const press = useRepeatPress();
  const [removed, setRemoved] = useState<Removed | null>(null);
  const find = (selector: string) => list.current?.querySelector<HTMLElement>(selector) ?? null;
  const undo = (index: number, restore: () => void) => {
    flushSync(() => {
      restore();
      setRemoved(null);
    });
    press.start();
    find(`[data-item="${index}"] h3`)?.focus();
  };
  return {
    list,
    /** 마지막으로 뺀 항목이다. 그 자리에 되돌리는 단추를 남긴다. */
    removed,
    /** 빼거나 되돌리면 누른 자리에 다른 단추가 온다. 이어 누른 것이 그 단추를 누르지 않게 한다. */
    dropRepeat: press.drop,
    moveItem: (index: number, direction: MoveDirection) => {
      const to = index + (direction === 'up' ? -1 : 1);
      const button = (at: number) => find(`[data-item="${at}"] [data-move="${direction}"]`);
      const top = (at: number) => button(at)?.getBoundingClientRect().top ?? 0;
      const from = top(index);
      flushSync(() => move(index, to));
      window.scrollBy({ top: top(to) - from, behavior: 'instant' });
      button(to)?.focus({ preventScroll: true });
    },
    removeItem: (index: number, name: string) => {
      flushSync(() => {
        const restore = remove(index);
        setRemoved({ index, name, undo: () => undo(index, restore) });
      });
      press.start();
      // 누르던 단추가 사라진다. 그 자리에 남은 글에서 이어 읽게 한다.
      find('[data-removed]')?.focus();
    },
    addItem: () => {
      flushSync(() => {
        add();
        // 새 항목이 마지막 빈자리를 쓰면 뺀 것을 되돌릴 자리가 없다.
        setRemoved(null);
      });
      find('[data-item]:last-of-type input')?.focus();
    }
  };
}
