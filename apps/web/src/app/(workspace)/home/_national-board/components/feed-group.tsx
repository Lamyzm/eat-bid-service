/**
 * @module 책임: 함께 들어온 소식 한 묶음 — 들어온 시각과 건수, 먼저 보일 몇 줄, 나머지를 펴는 단추 — 을 그린다. 먼저 보일 줄 수는 창 높이에 따라 달라 CSS가
 * 나눈다.
 */
'use client';

import { memo, useEffect, useId, useRef, useState, type ReactNode } from 'react';

import type { IntakeFeedGroup, IntakeFeedInput } from '@/api/intake';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { LoadingButton } from '@/shared/ui/loading-button';
import { ToneTag } from '@/shared/ui/tone-tag';

import type { AuctionRouteOf } from '@/app/(workspace)/home/_hooks/use-auction-route';
import { timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { useGroupRest, type GroupRest } from '../hooks/use-group-rest';
import { NEWS_NAME } from '../utils/news';
import { firstRowsOf, type FeedDays, type FirstRows } from '../utils/present-feed';
import { NoticeRow, ResultRow } from './feed-row';

/** 낮은 창과 휴대폰에서 감추는 것, 높은 창에서 감추는 것의 표시다. */
const LOW_HIDES = 'max-lg:hidden short:hidden';
const TALL_HIDES = 'tall:hidden';

/** 목록은 묶음을 몇 번에 나눠 붙인다. 이미 붙은 묶음은 다시 그리지 않는다. */
export const FeedGroup = memo(function FeedGroup({
  group,
  asked,
  days,
  auctionRoute
}: {
  readonly group: IntakeFeedGroup;
  readonly asked: IntakeFeedInput;
  readonly days: FeedDays;
  /** 목록이 한 번 읽어 넘긴다. 묶음이 주소를 직접 읽으면 칸을 여닫을 때마다 이미 붙은 줄까지 다시 그린다. */
  readonly auctionRoute: AuctionRouteOf;
}) {
  const [open, setOpen] = useState(false);
  const { kind, arrivedAt, count } = group;
  const rest = useGroupRest(group, asked, open && count > group.rows.length);
  const rows = uniqueRows(
    [group, ...rest.parts].flatMap((part) => rowsOf(part, asked, days, auctionRoute))
  );
  const first = firstRowsOf(count);
  const list = useRef<HTMLUListElement>(null);
  const keepPlace = useFocusOnNext(list);
  const headId = useId();
  return (
    <div role='group' aria-labelledby={headId} data-slot='feed-group'>
      <h4 id={headId} data-slot='feed-group-head'>
        <span className='tabular-nums'>{timeText(arrivedAt)}</span>{' '}
        <ToneTag tone={kind === 'notices' ? 'brand' : 'caution'} className='text-label font-bold'>
          {NEWS_NAME[kind]} {formatCount(count)}
        </ToneTag>
      </h4>
      <ul ref={list}>
        {(open ? rows : rows.slice(0, first.tall)).map(({ id, row }, index) => (
          <li
            key={id}
            data-slot='feed-row'
            className={open || index < first.low ? undefined : LOW_HIDES}
          >
            {row}
          </li>
        ))}
      </ul>
      {open ? (
        <RestButton
          kind={kind}
          left={count - rows.length}
          rest={rest}
          onPress={() => {
            keepPlace();
            rest.load();
          }}
        />
      ) : (
        <OpenButton
          kind={kind}
          count={count}
          first={first}
          onPress={() => {
            keepPlace();
            setOpen(true);
          }}
        />
      )}
    </div>
  );
});

const moreText = (kind: IntakeFeedGroup['kind'], left: number) =>
  `${NEWS_NAME[kind]} ${formatCount(left)} 더 보기`;

/** 접힌 묶음을 편다. 먼저 보인 줄 수가 창 높이에 따라 달라 남은 건수도 두 가지다. */
function OpenButton({
  kind,
  count,
  first,
  onPress
}: {
  readonly kind: IntakeFeedGroup['kind'];
  readonly count: number;
  readonly first: FirstRows;
  readonly onPress: () => void;
}) {
  if (count <= first.low) return null;
  return (
    <MoreButton className={count === first.tall ? TALL_HIDES : undefined} onClick={onPress}>
      <span className={TALL_HIDES}>{moreText(kind, count - first.low)}</span>
      <span className={LOW_HIDES}>{moreText(kind, count - first.tall)}</span>
    </MoreButton>
  );
}

/** 편 묶음에서 아직 받지 않은 줄을 받는다. */
function RestButton({
  kind,
  left,
  rest: { state },
  onPress
}: {
  readonly kind: IntakeFeedGroup['kind'];
  readonly left: number;
  readonly rest: GroupRest;
  readonly onPress: () => void;
}) {
  if (left <= 0 || state === 'done') return null;
  return (
    <MoreButton loading={state === 'loading'} onClick={onPress}>
      {state === 'failed' ? '다시 시도' : moreText(kind, left)}
    </MoreButton>
  );
}

interface DrawnRow {
  readonly id: string;
  readonly row: ReactNode;
}

/** 묶음을 다시 읽는 동안에는 앞 조각의 줄과 새로 미리 받은 줄이 겹칠 수 있다. */
function uniqueRows(rows: readonly DrawnRow[]): readonly DrawnRow[] {
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

function rowsOf(
  part: IntakeFeedGroup,
  asked: IntakeFeedInput,
  days: FeedDays,
  auctionRoute: AuctionRouteOf
): readonly DrawnRow[] {
  switch (part.kind) {
    case 'notices':
      return part.rows.map((row) => ({
        id: row.auctionAttemptId,
        row: (
          <NoticeRow
            row={row}
            href={auctionRoute(row.auctionAttemptId)}
            asked={asked}
            today={days.today}
          />
        )
      }));
    case 'results':
      return part.rows.map((row) => ({
        id: row.auctionAttemptId,
        row: (
          <ResultRow
            row={row}
            href={auctionRoute(row.auctionAttemptId)}
            asked={asked}
            listedDay={days.listedDay}
          />
        )
      }));
  }
}

function MoreButton({
  loading = false,
  className,
  onClick,
  children
}: {
  readonly loading?: boolean;
  readonly className?: string;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <LoadingButton
      variant='ghost'
      loading={loading}
      loadingLabel='불러오는 중이에요'
      onClick={onClick}
      className={cn(
        'h-11 w-full rounded-none border-x-0 border-b-0 border-line text-control font-semibold text-ink-3 hover:text-ink-1',
        className
      )}
    >
      {children}
    </LoadingButton>
  );
}

/**
 * 나머지를 펴면 단추가 사라지거나 아래로 내려간다. 초점을 새로 보인 첫 줄로 옮겨, 이어서 읽던 자리를 잃지 않게 한다. 줄을 받는 동안 다른 곳으로 초점을 옮겼으면 그대로
 * 둔다.
 */
function useFocusOnNext(list: { readonly current: HTMLUListElement | null }): () => void {
  const pressed = useRef<{ readonly next: number; readonly button: Element | null } | null>(null);
  useEffect(() => {
    if (pressed.current === null) return;
    const { next, button } = pressed.current;
    const row = list.current?.children[next];
    // 아직 없거나 감춰진 줄이면 다음 그리기에서 옮긴다. 앞 그리기의 effect가 누른 뒤에 돌 수 있고, 감춰진 줄은 초점을 받지 못한다.
    if (row === undefined || row.getClientRects().length === 0) return;
    pressed.current = null;
    // 누른 단추가 사라지면 초점은 문서로 돌아간다.
    const { activeElement, body } = document;
    if (activeElement !== null && activeElement !== button && activeElement !== body) return;
    row.querySelector('a')?.focus({ preventScroll: true });
  });
  return () => {
    const rows = [...(list.current?.children ?? [])];
    pressed.current = {
      next: rows.filter((row) => row.getClientRects().length > 0).length,
      button: document.activeElement
    };
  };
}
