/**
 * @module 책임: 보는 동안 자료가 바뀌면 바뀐 것만 움직이는 목록과 글이다. 차례가 바뀐 줄은 앞 자리에서 새 자리로 옮겨 가고, 새로 든 줄은 아래에서 올라오고,
 * 바뀐 이름은 서서히 선다. 차례와 글이 그대로면 아무것도 움직이지 않는다(#1289).
 *
 * Motion의 `layout`을 쓰지 않는다. 펼침판의 칸도 `layout`으로 움직여, 그 안의 줄까지 맡기면 칸을 여닫을 때마다 줄을 모두 다시 잰다.
 */
'use client';

import { Component, createRef, useLayoutEffect, useRef, type ReactNode } from 'react';

import { changedRowTime, changedTextTime } from '@/shared/lib/time-policy';

const SETTLE = 'cubic-bezier(0.25, 0.95, 0.25, 1)';

interface MovingRowsProps {
  /** 줄마다의 정체성이다. `children`의 `li`와 같은 차례, 같은 수다. */
  readonly order: readonly string[];
  readonly slot: string;
  readonly children: ReactNode;
}

type Tops = ReadonlyMap<string, number>;

/** class인 까닭은 `getSnapshotBeforeUpdate`다. 줄이 자리를 바꾸기 직전에 보이던 자리를 재는 일은 hook으로 할 수 없다. */
export class MovingRows extends Component<MovingRowsProps> {
  private readonly list = createRef<HTMLUListElement>();

  override getSnapshotBeforeUpdate(before: MovingRowsProps): Tops | null {
    if (before.order.join() === this.props.order.join()) return null;
    return new Map(this.shownRows(before.order).map(({ key, box }) => [key, box.top]));
  }

  override componentDidUpdate(_before: MovingRowsProps, _state: unknown, from: Tops | null): void {
    // 앞 그림이 보이지 않았으면(옆으로 비킨 칸) 어디서 왔는지 말할 것이 없다.
    if (from === null || from.size === 0) return;
    for (const { key, row, box } of this.shownRows(this.props.order)) {
      const top = from.get(key);
      if (top === box.top) continue;
      row.animate(
        top === undefined
          ? { opacity: [0, 1], translate: [`0 ${box.height}px`, '0 0'] }
          : // 앞선 줄이 밀려난 줄 위로 지나간다.
            { translate: [`0 ${top - box.top}px`, '0 0'], zIndex: top > box.top ? [1, 1] : [0, 0] },
        { duration: changedRowTime, easing: SETTLE }
      );
    }
  }

  /** 자리가 모자라 가려진 줄은 뺀다. */
  private shownRows(order: readonly string[]) {
    return [...(this.list.current?.children ?? [])].flatMap((row, index) => {
      const key = order[index];
      const box = row.getBoundingClientRect();
      return key === undefined || box.height === 0 ? [] : [{ key, row, box }];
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
