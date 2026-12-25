/**
 * @module 책임: 보는 동안 차례가 바뀌면 바뀐 줄만 움직이는 목록이다. 자리를 바꾼 줄은 보이던 자리에서 새 자리로 옮겨 가고, 새로 든 줄은 아래에서 올라온다.
 * 차례가 그대로면 아무것도 움직이지 않는다(#1289).
 *
 * Motion의 `layout`을 쓰지 않는다. 펼침판의 칸도 `layout`으로 움직여, 그 안의 줄까지 맡기면 칸을 여닫을 때마다 줄을 모두 다시 잰다.
 */
'use client';

import { Children, Component, createRef, isValidElement, type ReactNode } from 'react';

import { SETTLE_EASING } from '@/shared/lib/settle-curve';
import { changedRowTime } from '@/shared/lib/time-policy';

import { keepGrown } from './stay-grown';

interface MovingRowsProps {
  readonly slot: string;
  /** 저마다 바뀌지 않는 `key`가 있는 `li`다. `li`는 자리를 지키고, 그 맨 위에 붙은 바탕을 채운 요소 하나가 움직인다. */
  readonly children: ReactNode;
}

/** 화면에 보이던 줄 하나다. */
interface SeenRow {
  readonly key: string;
  /** 보이는 줄 가운데 몇째였는가다. 가려진 줄은 세지 않는다. */
  readonly line: number;
  /** 보이던 자리다. 옮기던 도중이면 그때 있던 자리다. */
  readonly top: number;
  /** 새 줄이 덮을 때까지 그 자리에 깔아 둘 그림이다. */
  readonly look: HTMLElement;
}

/** 지금 문서에 있는 줄 하나다. 움직이는 것은 `body`이고 `box`는 그것이 보이는 네모다. */
interface ShownRow {
  readonly key: string;
  readonly row: Element;
  readonly body: Element;
  readonly box: DOMRect;
  /** 다 옮긴 뒤 설 자리다. */
  readonly rest: number;
}

/** class인 까닭은 `getSnapshotBeforeUpdate`다. 줄이 자리를 바꾸기 직전에 보이던 자리를 재는 일은 hook으로 할 수 없다. */
export class MovingRows extends Component<MovingRowsProps> {
  private readonly list = createRef<HTMLUListElement>();

  override getSnapshotBeforeUpdate(before: MovingRowsProps): readonly SeenRow[] | null {
    const keys = keysOf(before.children);
    if (keys.join() === keysOf(this.props.children).join()) return null;
    return this.shownRows(keys).map((row, line) => ({
      key: row.key,
      line,
      top: row.box.top,
      look: lookOf(row)
    }));
  }

  override componentDidUpdate(
    _before: MovingRowsProps,
    _state: unknown,
    seen: readonly SeenRow[] | null
  ): void {
    // 앞 그림이 보이지 않았으면(옆으로 비킨 칸) 어디서 왔는지 말할 것이 없다.
    if (seen === null || seen.length === 0) return;
    const rows = this.shownRows(keysOf(this.props.children));
    for (const [line, { key, row, body, box, rest }] of rows.entries()) {
      // React는 자리가 그대로인 줄도 문서에 다시 끼울 수 있다.
      keepGrown(row);
      const was = seen.find((it) => it.key === key);
      // 제자리에 남은 줄은 앞서 옮기던 것도 그대로 이어 간다.
      if (was?.line === line) continue;
      // 옮기던 도중에 차례가 또 바뀌었으면 앞서 깐 그림은 이 자리에 있던 것이 아니다.
      while (row.firstElementChild !== body) row.firstElementChild?.remove();
      const move = body.animate(
        was === undefined
          ? { opacity: [0, 1], translate: [`0 ${box.height}px`, '0 0'] }
          : // 앞선 줄이 밀려난 줄 위로 지나간다.
            {
              translate: [`0 ${was.top - rest}px`, '0 0'],
              zIndex: was.top > rest ? [1, 1] : [0, 0]
            },
        { duration: changedRowTime, easing: SETTLE_EASING }
      );
      const under = seen.find((it) => it.line === line)?.look;
      if (under === undefined) continue;
      row.prepend(under);
      move.onfinish = () => under.remove();
    }
  }

  /** 자리가 모자라 가려진 줄은 뺀다. 앞서 깔아 둔 그림이 남아 있어도 움직이는 것은 맨 뒤에 있다. */
  private shownRows(keys: readonly string[]): readonly ShownRow[] {
    return [...(this.list.current?.children ?? [])].flatMap((row, index) => {
      const key = keys[index];
      const body = row.lastElementChild;
      const box = body?.getBoundingClientRect();
      if (key === undefined || body === null || !box?.height) return [];
      return [{ key, row, body, box, rest: row.getBoundingClientRect().top }];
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

function keysOf(rows: ReactNode): readonly string[] {
  return Children.toArray(rows).map((row) => String(isValidElement(row) ? row.key : row));
}

/**
 * 두 줄이 엇갈리거나 가려졌던 줄이 올라오는 동안 자리가 비지 않게, 그 자리에 보이던 그림을 깔아 둔다. 옮기던 도중이라 속이 아직 반 줄 넘게 떨어져 있으면 그
 * 자리에 보이던 것은 이미 깔려 있던 그림이다.
 */
function lookOf({ row, body, box, rest }: ShownRow): HTMLElement {
  const under = row.firstElementChild;
  if (under !== null && under !== body && Math.abs(box.top - rest) > box.height / 2)
    return under.cloneNode(true) as HTMLElement;
  // 줄마다 다른 색을 `li`가 준다(내 사업장).
  const look = row.cloneNode(false) as HTMLElement;
  look.append(body.cloneNode(true));
  look.ariaHidden = 'true';
  look.classList.add('absolute', 'inset-x-0', 'top-0');
  look.style.height = `${box.height}px`;
  keepGrown(look);
  return look;
}
