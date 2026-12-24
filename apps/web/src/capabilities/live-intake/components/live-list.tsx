/**
 * @module 책임: 줄이 끼어도 보던 줄의 레이아웃 자리가 그대로인(transform 자리, CLS 0) 묶음 목록을 그리고, 넓은 창에서는 같은 흐름을
 * 줄기 여럿으로 나눠 옆에 세운다. 묶음 머리·줄 꽂기·새 줄 강조·읽는 중 알림·
 * `맨 위로` 뒤 초점 옮기기를 맡고, 줄의 생김새와 뜻은 화면의 `renderRow`·`renderHead`가 소유한다(09 §9.3 `live-list`).
 *
 * 화면은 머리(`IntakeHeader`)와 이 목록을 함께 감싼 판에 `data-live-region`을 단다 — 초점이 목록에서 머리 칩으로 옮겨도 읽는 중으로
 * 보아야 칩을 누르는 동안 자동 반영이 칩을 지우지 않는다.
 *
 * shadcn Table은 줄 끼움 움직임이 없어 쓰지 않는다. 표 뜻이 필요한 화면은 `semantics="rowgroup"`으로 받고 `role="table"` 틀과 열
 * 머리를 바깥에 둔다.
 */
'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { useArrivalFlash } from '../hooks/use-arrival-flash';
import { useReading } from '../hooks/use-reading';
import {
  layoutLiveGroups,
  layoutStreams,
  stackOffset,
  streamCountOf,
  type LiveGroup,
  type StreamLayout
} from '../utils/live-layout';
import './live-list.css';

export interface LiveListProps<Row> {
  readonly groups: readonly LiveGroup<Row>[];
  readonly rowKey: (row: Row) => string;
  readonly renderRow: (row: Row) => ReactNode;
  /**
   * 묶음 머리 글. `hasHead`가 거짓인 묶음에는 부르지 않는다. `continued`는 줄기 경계에서 끊긴 묶음을 다음 줄기 맨 위에 다시 세운
   * 사본이다 — 낭독에서 빠지므로 id·바로 가기 자리(anchor)를 두지 않는다.
   */
  readonly renderHead?: (
    group: LiveGroup<Row>,
    options: { readonly continued: boolean }
  ) => ReactNode;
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
  /**
   * 넓은 창에서 나눌 수 있는 줄기 수의 상한(2~6)이다. 화면이 목록을 감싼 판에 `live-streams` container를 달면 그 폭에 따라 줄기
   * 수가 정해진다(live-list.css). 1이면 나누지 않는다.
   */
  readonly streams?: number;
  /** 줄기 경계에서 앞 줄과 떨어지면 안 되는 줄(재공고 하위 줄 따위)이면 참이다. 그 줄 앞에서는 줄기를 끊지 않는다. */
  readonly keepWithPrevious?: (row: Row) => boolean;
}

/** 줄기 수 k마다 자리를 CSS 변수로 싣는다. 폭 질의가 k를 고르면 그 변수만 읽는다 — 서버 그림과 첫 그림이 같다. */
function streamVars(key: string, plans: readonly (readonly [number, StreamLayout<unknown>])[]) {
  const vars: Record<string, string> = {};
  for (const [k, plan] of plans) {
    const place = plan.places.get(key);
    if (place === undefined) continue;
    vars[`--s${k}`] = String(place.stream);
    vars[`--y${k}`] = stackOffset(place.rowsBefore, place.headsBefore);
  }
  return vars;
}

function heightOf(plan: StreamLayout<unknown>): string {
  const parts = plan.columns.map((column) => stackOffset(column.rows, column.heads));
  return parts.length === 1 ? (parts[0] ?? '0px') : `max(${parts.join(', ')})`;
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
  className,
  streams = 1,
  keepWithPrevious
}: LiveListProps<Row>) {
  const layout = layoutLiveGroups(groups, rowKey);
  // 목록 길이가 허락하는 줄기 수의 상한이다(줄기당 8자리). 이보다 많은 줄기의 자리는 만들지 않아, 넓은 창에서도 줄기가 1360을
  // 넘지 않게 틀이 이 수만큼만 펼쳐진다(workspace-layout.css가 data-streams-max를 읽는다).
  const most = streamCountOf(layout.rowCount + layout.headCount, Math.min(6, streams));
  const plans = Array.from({ length: most - 1 }, (_unused, index) => {
    const k = index + 2;
    return [k, layoutStreams(layout, k, keepWithPrevious)] as const;
  });
  // 끊긴 묶음의 머리는 줄기 수마다 다르다. 모두 그려 두고 지금 줄기 수에 해당하는 것만 CSS가 보인다(data-on).
  const continuations = new Map<
    string,
    { group: LiveGroup<Row>; on: number[]; vars: Record<string, string> }
  >();
  for (const [k, plan] of plans) {
    for (const item of plan.continuations) {
      const entry = continuations.get(item.key) ?? { group: item.group, on: [], vars: {} };
      entry.on.push(k);
      entry.vars[`--s${k}`] = String(item.place.stream);
      entry.vars[`--y${k}`] = stackOffset(0, 0);
      continuations.set(item.key, entry);
    }
  }
  const bodyVars: Record<string, string> = {
    '--h1': stackOffset(layout.rowCount, layout.headCount)
  };
  for (const [k, plan] of plans) {
    bodyVars[`--h${k}`] = heightOf(plan as StreamLayout<unknown>);
  }
  const { flashing, settle } = useArrivalFlash(flash);
  const { topRef, listRef } = useReading(onReadingChange);

  // Next는 떠난 화면을 감춰 두었다가 돌아올 때 effect를 다시 돌린다. 한 번 옮긴 초점은 넘어가야 공고에 다녀온 뒤 맨 위 새 줄로
  // 튀지 않는다. 번호(`id`)는 목록을 새로 읽으면 처음부터 다시 세므로 객체로 견준다.
  const moved = useRef<LiveListProps<Row>['focus']>(null);
  useEffect(() => {
    if (focus === null || focus === moved.current) return;
    moved.current = focus;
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
      <div
        ref={listRef}
        className={cn('live-list', className)}
        data-streams={plans.length === 0 ? undefined : plans.map(([k]) => k).join(' ')}
        data-streams-max={streams > 1 ? most : undefined}
      >
        <List
          role={semantics === 'rowgroup' ? 'rowgroup' : undefined}
          aria-label={label}
          className='live-list__body m-0 block list-none p-0'
          // 판 높이는 줄 수만큼 늘어난다 — 목록이 화면보다 짧으면 목록 뒤 내용은 늘어난 만큼 내려간다. 붙들지 않을 때 줄이 내려가는
          // 것은 눈에 보이는 의도된 움직임이다.
          style={bodyVars as CSSProperties}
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
              style={
                {
                  '--y1': stackOffset(slot.rowsBefore, slot.headsBefore),
                  ...streamVars(
                    slot.key,
                    plans as readonly (readonly [number, StreamLayout<unknown>])[]
                  )
                } as CSSProperties
              }
            >
              {slot.kind === 'head'
                ? renderHead?.(slot.group, { continued: false })
                : renderRow(slot.row)}
            </Slot>
          ))}
          {[...continuations].map(([key, entry]) => (
            <Slot
              key={key}
              aria-hidden='true'
              data-kind='head'
              data-cont=''
              data-on={entry.on.join(' ')}
              className='live-list__slot'
              style={entry.vars as CSSProperties}
            >
              {renderHead?.(entry.group, { continued: true })}
            </Slot>
          ))}
        </List>
      </div>
    </>
  );
}
