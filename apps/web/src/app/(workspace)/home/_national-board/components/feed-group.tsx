/**
 * @module 책임: 함께 들어온 소식 한 묶음 — 들어온 시각과 건수, 먼저 보일 몇 줄, 나머지를 펴는 단추 — 을 그린다. 먼저 보일 줄 수는 창 높이에 따라 달라 CSS가
 * 나눈다.
 */
'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import type { IntakeFeedGroup, IntakeFeedInput } from '@/api/intake';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { LoadingButton } from '@/shared/ui/loading-button';
import { ToneTag } from '@/shared/ui/tone-tag';

import { timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { useGroupRest } from '../hooks/use-group-rest';
import { NEWS_NAME } from '../utils/news';
import { firstRowsOf, type FirstRows } from '../utils/present-feed';
import { NoticeRow, ResultRow } from './feed-row';

/** 낮은 창과 휴대폰에서 감추는 것, 높은 창에서 감추는 것의 표시다. */
const LOW_HIDES = 'max-lg:hidden short:hidden';
const TALL_HIDES = 'tall:hidden';

/** 펴기 전에 감출 줄인가다. */
function hiddenRow(index: number, { low, tall }: FirstRows): string | undefined {
  if (index >= tall) return 'hidden';
  return index >= low ? LOW_HIDES : undefined;
}

export function FeedGroup({
  group,
  asked,
  today
}: {
  readonly group: IntakeFeedGroup;
  readonly asked: IntakeFeedInput;
  readonly today: string;
}) {
  const [open, setOpen] = useState(false);
  const { kind, arrivedAt, count } = group;
  const received = group.rows.length;
  const rest = useGroupRest(group, asked, open && count > received);
  const parts = [group, ...rest.parts];
  const drawn = parts.reduce((sum, { rows }) => sum + rows.length, 0);
  const first = firstRowsOf(count);
  const list = useRef<HTMLUListElement>(null);
  const keepPlace = useFocusOnNext(list);
  const headId = useId();
  const more = (left: number) => `${NEWS_NAME[kind]} ${formatCount(left)} 더 보기`;
  return (
    <div role='group' aria-labelledby={headId} data-slot='feed-group'>
      <h4 id={headId} data-slot='feed-group-head'>
        <span className='tabular-nums'>{timeText(arrivedAt)}</span>{' '}
        <ToneTag tone={kind === 'notices' ? 'brand' : 'caution'} className='text-label font-bold'>
          {NEWS_NAME[kind]} {formatCount(count)}
        </ToneTag>
      </h4>
      <ul ref={list}>
        {parts
          .flatMap((part) => rowsOf(part, asked, today))
          .map(({ id, row }, index) => (
            <li
              key={id}
              data-slot='feed-row'
              className={open ? undefined : hiddenRow(index, first)}
            >
              {row}
            </li>
          ))}
      </ul>
      {open ? (
        count > drawn ? (
          <MoreButton
            loading={rest.state === 'loading'}
            onClick={() => {
              keepPlace();
              rest.load();
            }}
          >
            {rest.state === 'failed' ? '다시 시도' : more(count - drawn)}
          </MoreButton>
        ) : null
      ) : count > first.low ? (
        <MoreButton
          className={count === first.tall ? TALL_HIDES : undefined}
          onClick={() => {
            keepPlace();
            setOpen(true);
          }}
        >
          <span className={TALL_HIDES}>{more(count - first.low)}</span>
          <span className={LOW_HIDES}>{more(count - first.tall)}</span>
        </MoreButton>
      ) : null}
    </div>
  );
}

function rowsOf(
  part: IntakeFeedGroup,
  asked: IntakeFeedInput,
  today: string
): readonly { readonly id: string; readonly row: ReactNode }[] {
  switch (part.kind) {
    case 'notices':
      return part.rows.map((row) => ({
        id: row.auctionAttemptId,
        row: <NoticeRow row={row} asked={asked} today={today} />
      }));
    case 'results':
      return part.rows.map((row) => ({
        id: row.auctionAttemptId,
        row: <ResultRow row={row} asked={asked} />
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

/** 나머지를 펴면 단추가 사라지거나 아래로 내려간다. 초점을 새로 보인 첫 줄로 옮겨, 이어서 읽던 자리를 잃지 않게 한다. */
function useFocusOnNext(list: { readonly current: HTMLUListElement | null }): () => void {
  const next = useRef<number | null>(null);
  useEffect(() => {
    if (next.current === null) return;
    const row = list.current?.children[next.current];
    if (row === undefined) return;
    next.current = null;
    row.querySelector('a')?.focus({ preventScroll: true });
  });
  return () => {
    const rows = [...(list.current?.children ?? [])];
    next.current = rows.filter((row) => row.getClientRects().length > 0).length;
  };
}
