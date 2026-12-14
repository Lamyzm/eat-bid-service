/**
 * @module 책임: 줄이 끼어도 보던 줄의 레이아웃 자리가 그대로인(transform 자리, CLS 0) 묶음 목록을 그린다. 묶음 머리·줄 꽂기·새 줄 강조·읽는 중 알림·
 * `맨 위로` 뒤 초점 옮기기를 맡고, 줄의 생김새와 뜻은 화면의 `renderRow`·`renderHead`가 소유한다(09 §9.3 `live-list`).
 *
 * 화면은 머리(`IntakeHeader`)와 이 목록을 함께 감싼 판에 `data-live-region`을 단다 — 초점이 목록에서 머리 칩으로 옮겨도 읽는 중으로
 * 보아야 칩을 누르는 동안 자동 반영이 칩을 지우지 않는다.
 *
 * shadcn Table은 줄 끼움 움직임이 없어 쓰지 않는다. 표 뜻이 필요한 화면은 `semantics="rowgroup"`으로 받고 `role="table"` 틀과 열
 * 머리를 바깥에 둔다.
 */
'use client';

import { useEffect, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { useArrivalFlash } from '../hooks/use-arrival-flash';
import { useReading } from '../hooks/use-reading';
import { layoutLiveGroups, stackOffset, type LiveGroup } from '../utils/live-layout';
import './live-list.css';

export interface LiveListProps<Row> {
  readonly groups: readonly LiveGroup<Row>[];
  readonly rowKey: (row: Row) => string;
  readonly renderRow: (row: Row) => ReactNode;
  /** 묶음 머리 글. `hasHead`가 거짓인 묶음에는 부르지 않는다. */
  readonly renderHead?: (group: LiveGroup<Row>) => ReactNode;
  /** `list`는 `ul`·`li`, `rowgroup`은 표 몸(바깥에 `role="table"`과 열 머리가 있음)이다. */
  readonly semantics?: 'list' | 'rowgroup';
  readonly label?: string;
  /** 새로 끼운 줄. 강조가 이 줄에만 한 번 돈다. */
  readonly flash: { readonly id: number; readonly keys: readonly string[] } | null;
  /** 사용자가 `맨 위로`·다시 켜기로 끼운 뒤 초점이 갈 줄. */
  readonly focus: { readonly id: number; readonly key: string } | null;
  /** 목록을 읽는 중(내렸거나 초점이 안에 있음)인지 알린다. 화면이 이 값으로 새 줄을 붙든다. */
  readonly onReadingChange: (reading: boolean) => void;
  /** 폭마다 줄·머리 높이(`--live-row-h`·`--live-head-h`)를 바꾸는 class. */
  readonly className?: string;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function LiveList<Row>({
  groups,
  rowKey,
  renderRow,
  renderHead,
  semantics = 'list',
  label,
  flash,
  focus,
  onReadingChange,
  className
}: LiveListProps<Row>) {
  const layout = layoutLiveGroups(groups, rowKey);
  const { flashing, settle } = useArrivalFlash(flash);
  const { topRef, listRef } = useReading(onReadingChange);

  useEffect(() => {
    if (focus === null) return;
    const list = listRef.current;
    const slot = [...(list?.querySelectorAll<HTMLElement>('[data-key]') ?? [])].find(
      (element) => element.dataset.key === focus.key
    );
    const target = slot?.querySelector<HTMLElement>(FOCUSABLE) ?? null;
    topRef.current?.scrollIntoView({ block: 'nearest' });
    target?.focus({ preventScroll: true });
  }, [focus, listRef, topRef]);

  const List = semantics === 'list' ? 'ul' : 'div';
  const Slot = semantics === 'list' ? 'li' : 'div';
  return (
    <>
      <div ref={topRef} aria-hidden='true' className='h-px' />
      <div ref={listRef} className={cn('live-list', className)}>
        <List
          role={semantics === 'rowgroup' ? 'rowgroup' : undefined}
          aria-label={label}
          className='m-0 block list-none p-0'
          // 판 높이는 줄 수만큼 늘어난다 — 목록이 화면보다 짧으면 목록 뒤 내용은 늘어난 만큼 내려간다. 붙들지 않을 때 줄이 내려가는
          // 것은 눈에 보이는 의도된 움직임이다.
          style={{ height: stackOffset(layout.rowCount, layout.headCount) }}
        >
          {layout.slots.map((slot) => (
            <Slot
              key={slot.key}
              data-key={slot.key}
              data-kind={slot.kind}
              data-arrived={flashing.has(slot.key) ? '' : undefined}
              onAnimationEnd={(event) => {
                // 떠오름(200ms)이 먼저 끝난다. 강조가 끝날 때만 거둔다.
                if (event.animationName === 'live-list-arrive') settle(slot.key);
              }}
              className='live-list__slot'
              style={{ transform: `translateY(${stackOffset(slot.rowsBefore, slot.headsBefore)})` }}
            >
              {slot.kind === 'head' ? renderHead?.(slot.group) : renderRow(slot.row)}
            </Slot>
          ))}
        </List>
      </div>
    </>
  );
}
