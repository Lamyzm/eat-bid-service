/**
 * @module 책임: 마감일마다 묶은 공고 표와 이어 읽기를 그린다. 방향키로 줄을 옮기면 초점과 고른 공고가 함께 가고, Enter를 누르면 고른 공고의 카드로 간다.
 */
'use client';

import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import type { NoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import type { EnteredBy } from '../hooks/use-entered';
import type { NoticeValues } from '../hooks/use-notice-values';
import { groupNotices } from '../utils/group-notices';
import { onlyNational } from '../utils/present-values';
import { NoticeRow } from './notice-row';
import { NationalMark } from './value-cell';

const COLUMNS = [
  ['time', '마감'],
  ['school', '학교'],
  ['area', '참가 제한'],
  ['floor', '하한율'],
  ['base', '기초금액'],
  ['value', 'eatbid 추천']
] as const;

/** 글은 왼쪽, 숫자는 오른쪽에 맞춘다. */
const LEFT: ReadonlySet<string> = new Set(['time', 'school', 'area']);

export function NoticeTable({
  list,
  values,
  enteredBy,
  countOn,
  selectedId,
  onSelect
}: {
  readonly list: NoticeList;
  readonly values: NoticeValues;
  readonly enteredBy: EnteredBy;
  /** 그날 마감하는 공고 수다. 모르면 null이다. */
  readonly countOn: (day: string) => number | null;
  /** 카드에 세울 공고를 아직 정하지 못했으면 null이다. */
  readonly selectedId: string | null;
  readonly onSelect: (id: string, opened: boolean, keyboard: boolean) => void;
}) {
  const body = useRef<HTMLTableElement>(null);
  const { notices, today, more } = list;
  // 고른 줄이 없는 동안에도 자판으로 표에 들어올 수 있다.
  const stopId = selectedId ?? notices[0]?.auctionAttemptId;
  const groups = useMemo(() => groupNotices(notices, today, countOn), [notices, today, countOn]);

  const national = useMemo(
    () =>
      onlyNational(
        notices.flatMap(({ auctionAttemptId }) => {
          const read = values(auctionAttemptId);
          return read.kind === 'row' ? [read.row] : [];
        })
      ),
    [notices, values]
  );

  function move(event: KeyboardEvent) {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    const from = notices.findIndex(({ auctionAttemptId }) => auctionAttemptId === stopId);
    const next = notices[from + step]?.auctionAttemptId;
    if (from === -1 || next === undefined) return;
    event.preventDefault();
    onSelect(next, false, true);
    body.current?.querySelector<HTMLElement>(`[data-notice='${next}']`)?.focus();
  }

  return (
    <>
      <Table ref={body} density='kit' aria-label='마감 순 공고' onKeyDown={move}>
        <TableHeader>
          <TableRow>
            {COLUMNS.map(([column, name]) => (
              <TableHead
                key={column}
                scope='col'
                data-column={column}
                className={LEFT.has(column) ? 'text-left' : undefined}
              >
                {name}
                {column === 'value' && national ? <NationalMark /> : null}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        {groups.map(({ key, title, count, lines }) => (
          <TableBody key={key}>
            <TableRow variant='group'>
              {/* 좁은 창에서 숨기는 세 열은 합치지 않는다. 합친 칸이 숨긴 열까지 세면 표가 빈 열을 만들어 다른 열이 좁아진다. */}
              <TableHead scope='rowgroup' colSpan={COLUMNS.length - 3}>
                {title}
                {count === null ? null : (
                  <span className='ml-2 font-normal text-ink-3'>{formatCount(count)}</span>
                )}
              </TableHead>
              <TableCell data-column='area' />
              <TableCell data-column='floor' />
              <TableCell data-column='base' />
            </TableRow>
            {lines.map((line) => (
              <NoticeRow
                key={line.id}
                line={line}
                value={values(line.id)}
                marked={!national}
                entered={enteredBy(line.id).length > 0}
                selected={line.id === selectedId}
                stop={line.id === stopId}
                onSelect={onSelect}
              />
            ))}
          </TableBody>
        ))}
      </Table>
      {more === null ? null : <More key={notices.length} more={more} />}
    </>
  );
}

/** 끝이 가까워지면 다음 쪽을 부른다. 못 읽었으면 저절로 되풀이하지 않고 단추로 다시 시도한다. */
function More({ more }: { readonly more: NonNullable<NoticeList['more']> }) {
  const mark = useRef<HTMLDivElement>(null);
  const load = useRef(more.load);
  useEffect(() => {
    load.current = more.load;
  });
  useEffect(() => {
    const element = mark.current;
    if (element === null || more.failed || more.loading) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) load.current();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [more.failed, more.loading]);
  return (
    <div data-slot='notice-more'>
      <div ref={mark} aria-hidden data-slot='notice-more-mark' />
      {more.failed ? <p role='alert'>공고를 더 불러오지 못했어요</p> : null}
      <LoadingButton variant='secondary' loading={more.loading} onClick={more.load}>
        {more.failed ? '다시 시도' : '더 보기'}
      </LoadingButton>
    </div>
  );
}
