/**
 * @module 책임: 보는 동안 자료가 바뀌면 바뀐 것만 움직이는 목록과 글이다. 차례가 바뀐 줄은 앞 자리에서 새 자리로 옮겨 가고, 새로 든 줄은 아래에서 올라오고,
 * 바뀐 이름은 서서히 선다. 차례와 글이 그대로면 아무것도 움직이지 않는다(#1289).
 *
 * Motion의 `layout`을 쓰지 않는다. 펼침판의 칸도 `layout`으로 움직여, 그 안의 줄까지 맡기면 칸을 여닫을 때마다 줄을 모두 다시 잰다.
 */
'use client';

import { Component, createRef, useLayoutEffect, useRef, type ReactNode } from 'react';

import { changedRowTime, changedTextTime } from '@/shared/lib/time-policy';

import { keepGrown } from './stay-grown';

const SETTLE = 'cubic-bezier(0.25, 0.95, 0.25, 1)';

interface MovingRowsProps {
  /** 줄마다의 정체성이다. `children`의 `li`와 같은 차례, 같은 수다. */
  readonly order: readonly string[];
  readonly slot: string;
  /** `li`마다 속은 바탕을 채운 요소 하나다. `li`는 자리를 지키고 이 속이 움직인다. */
  readonly children: ReactNode;
}

/** 화면에 보이던 줄 하나다. */
interface SeenRow {
  readonly key: string;
  readonly top: number;
  /** 새 줄이 덮을 때까지 그 자리에 깔아 둘 그림이다. */
  readonly look: HTMLElement;
}

/** class인 까닭은 `getSnapshotBeforeUpdate`다. 줄이 자리를 바꾸기 직전에 보이던 자리를 재는 일은 hook으로 할 수 없다. */
export class MovingRows extends Component<MovingRowsProps> {
  private readonly list = createRef<HTMLUListElement>();

  override getSnapshotBeforeUpdate(before: MovingRowsProps): readonly SeenRow[] | null {
    if (before.order.join() === this.props.order.join()) return null;
    return this.shownRows(before.order).map(({ key, row, body, box }) => ({
      key,
      top: box.top,
      look: lookOf(row, body, box.height)
    }));
  }

  override componentDidUpdate(
    _before: MovingRowsProps,
    _state: unknown,
    seen: readonly SeenRow[] | null
  ): void {
    // 앞 그림이 보이지 않았으면(옆으로 비킨 칸) 어디서 왔는지 말할 것이 없다.
    if (seen === null || seen.length === 0) return;
    for (const { key, row, body, box } of this.shownRows(this.props.order)) {
      const from = seen.find((it) => it.key === key)?.top;
      if (from === box.top) continue;
      keepGrown(row);
      const move = body.animate(
        from === undefined
          ? { opacity: [0, 1], translate: [`0 ${box.height}px`, '0 0'] }
          : // 앞선 줄이 밀려난 줄 위로 지나간다.
            {
              translate: [`0 ${from - box.top}px`, '0 0'],
              zIndex: from > box.top ? [1, 1] : [0, 0]
            },
        { duration: changedRowTime, easing: SETTLE }
      );
      const under = seen.find((it) => it.top === box.top)?.look;
      if (under === undefined) continue;
      row.prepend(under);
      move.onfinish = () => under.remove();
    }
  }

  /** 자리가 모자라 가려진 줄은 뺀다. 앞서 깔아 둔 그림이 남아 있어도 줄의 속은 맨 뒤에 있다. */
  private shownRows(order: readonly string[]) {
    return [...(this.list.current?.children ?? [])].flatMap((row, index) => {
      const key = order[index];
      const body = row.lastElementChild;
      const box = body?.getBoundingClientRect();
      return key === undefined || body === null || !box?.height ? [] : [{ key, row, body, box }];
    });
  }

  override render() {
    return (
      <ul ref={this.list} data-slot={this.props.slot} className='*:relative'>
        {this.props.children}
      </ul>
    );
  }
}

/** 두 줄이 엇갈리거나 가려졌던 줄이 올라오는 동안 자리가 비지 않게, 앞 줄의 그림을 그 자리에 깔아 둔다. */
function lookOf(row: Element, body: Element, height: number): HTMLElement {
  // 줄마다 다른 색을 `li`가 준다(내 사업장).
  const look = row.cloneNode(false) as HTMLElement;
  look.append(body.cloneNode(true));
  look.ariaHidden = 'true';
  look.classList.add('absolute', 'inset-x-0', 'top-0');
  look.style.height = `${height}px`;
  keepGrown(look);
  return look;
}

/** 이름처럼 굴릴 숫자가 없는 글이다. 다른 글로 바뀌면 서서히 선다. */
export function ChangedText({ children }: { readonly children: string }) {
  const place = useRef<HTMLSpanElement>(null);
  const shown = useRef(children);
  useLayoutEffect(() => {
    if (shown.current === children) return;
    shown.current = children;
    place.current?.animate({ opacity: [0, 1] }, { duration: changedTextTime, easing: 'ease-out' });
  }, [children]);
  return <span ref={place}>{children}</span>;
}
