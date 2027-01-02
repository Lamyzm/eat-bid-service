/**
 * @module 책임: 마감 날과 시각으로 묶은 공고 목록과 이어 읽기를 그린다. 방향키로 줄을 옮기면 초점과 고른 공고가 함께 가고, Enter를 누르면 고른 공고의 카드로 간다.
 * 좁은 창의 첫 화면은 앞의 몇 건만 보이고 `더 보기`로 잇는다. 목록 아래에 마감, 지역, 품목 칸이 있어서다.
 */
'use client';

import { useCallback, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

import { useCopy } from '@/entities/own-value/hooks/use-copy';
import { Button } from '@/shared/ui/button';
import type { DrawnRows } from '@/shared/ui/expand-board/use-draw-limit';

import { DeadlineGroups } from '@/app/(workspace)/work/_components/deadline-groups';
import { CopiedNote } from '@/app/(workspace)/work/_components/firm-value';
import { MoreNotices } from '@/app/(workspace)/work/_components/more-notices';
import type { NoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import type { OwnOf } from '@/app/(workspace)/work/_hooks/use-notice-own';
import { firstNotices, groupNotices } from '@/app/(workspace)/work/_utils/group-notices';
import { copiedIn } from '@/app/(workspace)/work/_utils/firm-line';
import type { PhoneRows } from '../hooks/use-phone-rows';
import { lateIds, tabStops } from '../utils/folded-rows';
import type { MarkShape } from '../utils/notice-marks';
import { viewedId } from '../utils/viewed-firm';
import { NoticeRow } from './notice-row';

/** 나누지 않고 읽은 공고를 다 그린다. */
const WHOLE: DrawnRows = { limit: Infinity, end: () => undefined, drawMore: () => undefined };

export function NoticeGroups({
  list,
  ownOf,
  shape,
  columns,
  countOn,
  shownId,
  phone,
  drawing: { limit, end, drawMore } = WHOLE,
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
  readonly shownId: string | null;
  /** 좁은 창에서 줄마다 값을 보일 사업장과, 접어 둔 공고를 편 사실이다. 첫 화면만 준다. */
  readonly phone?: PhoneRows;
  /** 앞에서부터 몇 건까지 그리는지다. 펼친 칸의 옆 목록만 준다. 한 번에 다 그리면 칸을 펼치는 순간 화면이 멈춘다. */
  readonly drawing?: DrawnRows;
  readonly onSelect: (id: string, opened: boolean, keyboard: boolean) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const { notices, today, asOf } = list;
  const { copied, copy } = useCopy();
  const viewed = phone?.viewed;
  const unfold = phone?.unfold;
  const ids = useMemo(() => notices.map(({ auctionAttemptId }) => auctionAttemptId), [notices]);
  const late = useMemo(() => lateIds(ids), [ids]);
  const isFolded = phone !== undefined && !phone.isUnfolded && late.size > 0;
  const undrawn = useMemo(() => new Set(ids.slice(limit)), [ids, limit]);
  const stops = tabStops(ids, shownId, isFolded ? late : undrawn);
  const groups = useMemo(() => groupNotices(notices, today, countOn), [notices, today, countOn]);
  // 이 목록에서 뒤쪽의 공고를 고르면 편다. 펼친 다른 칸에서 고른 공고로는 펴지 않는다. 목록 아래의 그 칸이 화면 몇 장 밑으로 밀린다.
  const pick = useCallback(
    (id: string, opened: boolean, keyboard: boolean) => {
      if (late.has(id)) unfold?.();
      onSelect(id, opened, keyboard);
    },
    [late, unfold, onSelect]
  );
  const move = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      if (step === 0) return;
      const id = event.currentTarget.dataset.notice;
      const from = id === undefined ? -1 : ids.indexOf(id);
      const next = ids[from + step];
      if (from === -1 || next === undefined) return;
      event.preventDefault();
      // 글쇠를 누르고 있으면 그리는 것보다 빨리 내려온다. 초점이 갈 줄부터 그린다.
      if (undrawn.has(next)) return drawMore();
      // 접어 둔 줄에는 초점이 가지 않는다. 고르면 목록이 펴지므로 편 다음에 초점을 옮긴다.
      flushSync(() => pick(next, false, true));
      root.current?.querySelector<HTMLElement>(`[data-notice='${next}']`)?.focus();
    },
    [ids, undrawn, drawMore, pick]
  );
  const showMore = () => {
    const [first] = late;
    flushSync(() => unfold?.());
    // 누른 단추가 사라진다. 이어서 보이는 첫 공고로 초점을 옮긴다.
    root.current
      ?.querySelector<HTMLElement>(`[data-notice='${first}']`)
      ?.focus({ preventScroll: true });
  };
  return (
    <>
      <div
        ref={root}
        data-slot='notice-groups'
        data-marks={shape}
        data-folded={isFolded || undefined}
      >
        {shape === 'columns' ? columns : null}
        <DeadlineGroups
          groups={firstNotices(groups, limit)}
          asOf={asOf}
          row={(line) => (
            <NoticeRow
              line={line}
              own={ownOf(line.id)}
              shape={shape}
              selected={line.id === shownId}
              stop={stops.has(line.id)}
              isLate={late.has(line.id)}
              viewed={viewed}
              copied={copiedIn(copied, line.id)}
              onCopy={copy}
              onSelect={pick}
              onMove={move}
            />
          )}
        />
        {isFolded ? (
          <Button variant='neutral' data-slot='notice-unfold' onClick={showMore}>
            더 보기
          </Button>
        ) : null}
      </div>
      {/* 읽은 공고를 다 그린 뒤에야 다음 쪽을 부른다. */}
      {undrawn.size > 0 ? <div ref={end} aria-hidden /> : <MoreNotices list={list} />}
      {viewed === undefined ? null : (
        <CopiedNote copied={copied} days={groups} ownOf={ownOf} businessId={viewedId(viewed)} />
      )}
    </>
  );
}
