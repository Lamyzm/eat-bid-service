/**
 * @module 책임: 마감 날과 시각으로 묶은 공고 목록과 이어 읽기를 그린다. 방향키로 줄을 옮기면 초점과 고른 공고가 함께 가고, Enter를 누르면 고른 공고의 카드로 간다.
 */
'use client';

import { useCallback, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';

import { DeadlineGroups } from '@/app/(workspace)/work/_components/deadline-groups';
import { MoreNotices } from '@/app/(workspace)/work/_components/more-notices';
import type { NoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import type { OwnOf } from '@/app/(workspace)/work/_hooks/use-notice-own';
import { groupNotices } from '@/app/(workspace)/work/_utils/group-notices';
import type { MarkShape } from '../utils/notice-marks';
import { NoticeRow } from './notice-row';

export function NoticeGroups({
  list,
  ownOf,
  shape,
  columns,
  countOn,
  selectedId,
  onSelect
}: {
  readonly list: NoticeList;
  readonly ownOf: OwnOf;
  readonly shape: MarkShape;
  /** 사업장마다의 값을 열로 세울 때 그 열 위에 붙박이는 이름이다. */
  readonly columns: ReactNode;
  /** 그날 마감하는 공고 수다. 모르면 null이다. */
  readonly countOn: (day: string) => number | null;
  /** 카드에 세울 공고를 아직 정하지 못했으면 null이다. */
  readonly selectedId: string | null;
  readonly onSelect: (id: string, opened: boolean, keyboard: boolean) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const { notices, today, asOf } = list;
  // 고른 줄이 없는 동안에도 자판으로 목록에 들어올 수 있다.
  const stopId = selectedId ?? notices[0]?.auctionAttemptId;
  const groups = useMemo(() => groupNotices(notices, today, countOn), [notices, today, countOn]);
  const move = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      if (step === 0) return;
      const id = event.currentTarget.dataset.notice;
      const from = notices.findIndex(({ auctionAttemptId }) => auctionAttemptId === id);
      const next = notices[from + step]?.auctionAttemptId;
      if (from === -1 || next === undefined) return;
      event.preventDefault();
      onSelect(next, false, true);
      root.current?.querySelector<HTMLElement>(`[data-notice='${next}']`)?.focus();
    },
    [notices, onSelect]
  );
  return (
    <>
      <div ref={root} data-slot='notice-groups' data-marks={shape}>
        {shape === 'columns' ? columns : null}
        <DeadlineGroups
          groups={groups}
          asOf={asOf}
          row={(line) => (
            <NoticeRow
              line={line}
              own={ownOf(line.id)}
              shape={shape}
              selected={line.id === selectedId}
              stop={line.id === stopId}
              onSelect={onSelect}
              onMove={move}
            />
          )}
        />
      </div>
      <MoreNotices list={list} />
    </>
  );
}
