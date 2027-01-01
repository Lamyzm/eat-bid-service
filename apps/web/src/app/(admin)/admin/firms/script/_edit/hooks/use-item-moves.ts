/**
 * @module 책임: 대본의 차례와 답을 위아래로 옮기거나, 빼거나, 더한 뒤 초점과 화면의 자리를 이어 준다. 옮긴 항목은 누르던 단추 밑에 남아 이어 누를 수 있고,
 * 잘못 뺀 항목은 되돌릴 수 있다(#1693).
 */
'use client';

import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

import { useRepeatPress } from '@/app/(admin)/admin/firms/_hooks/use-repeat-press';
import { withJosa } from '@/shared/lib/josa';
import { closeNotice, notifyUndo } from '@/shared/ui/notify';

const TOAST = 'operator-call-script-removed';

export type MoveDirection = 'up' | 'down';

interface ItemChanges {
  readonly move: (from: number, to: number) => void;
  /** 뺀 항목을 그 자리에 다시 넣는 함수를 돌려준다. */
  readonly remove: (index: number) => () => void;
  readonly add: () => void;
}

export function useItemMoves({ move, remove, add }: ItemChanges) {
  const list = useRef<HTMLElement>(null);
  const press = useRepeatPress();
  const find = (selector: string) => list.current?.querySelector<HTMLElement>(selector) ?? null;
  const focusTitle = (index: number) => {
    const title = find(`[data-item="${index}"] h3`);
    title?.focus();
    return title !== null;
  };
  // 저장하거나 그만두면 되돌릴 칸이 없다.
  useEffect(() => () => closeNotice(TOAST), []);
  return {
    list,
    /** 빼면 다음 항목이 같은 자리로 올라온다. 이어 누른 것이 그 항목까지 빼지 않게 한다. */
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
      const restore = flushSync(() => remove(index));
      press.start();
      // 누르던 단추가 사라진다. 그 자리에 온 항목의 이름에서 이어 읽게 한다.
      if (!focusTitle(index) && !focusTitle(index - 1)) find('[data-add]')?.focus();
      notifyUndo(`${withJosa(name, '을/를')} 뺐어요`, {
        id: TOAST,
        label: '되돌리기',
        onUndo: () => {
          flushSync(restore);
          focusTitle(index);
        }
      });
    },
    addItem: () => {
      // 새 항목이 마지막 빈자리를 쓰면 뺀 것을 되돌릴 자리가 없다.
      closeNotice(TOAST);
      flushSync(add);
      find('[data-item]:last-of-type input')?.focus();
    }
  };
}
