/**
 * @module 책임: 오늘 수집 한 칸의 판 — 칸 머리(제목·기준 글·기다림 칩·건수 문장), 안쪽에서 스크롤하는 회차 묶음 즉시 반영 목록, 빈 칸,
 * 끝 자리(무한 스크롤·끝 표시·맨 위로) — 를 그리고, 단추로 더 받기를 마치면 초점을 새로 받은 첫 줄로 옮긴다. 줄의 생김새는 칸(새 공고·개찰 결과)이 `renderRow`로 준다.
 *
 * 판에 `data-live-region`을 단다 — 초점이 목록에서 머리 칩으로 옮겨도 읽는 중으로 보아야 칩을 누르는 동안 자동 반영이 칩을 지우지 않는다.
 * 판 높이는 넓은 창에서 고정이고 목록은 안에서 스크롤한다(L3 고정 판) — 줄이 들어와도 판 아래 시도 판·회차 띠가 밀리지 않는다(CLS 0).
 */
'use client';

import { useEffect, useRef, type ReactNode } from 'react';

import { LiveList, type IntakeHeaderView, type LiveGroup } from '@/capabilities/live-intake';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

import type { RunMoreView, TodayItem } from '../utils/present-today-lists';
import { LaneTail } from './lane-tail';
import { RunMoreRow } from './run-more-row';

export interface TodayLanePanelProps<View extends { readonly key: string }> {
  readonly id: string;
  readonly title: string;
  /** 칸 머리 아래 기준 글 `받은 시각 순 · 기초금액`. 시도를 고르면 앞에 `경남만`이 붙는다. */
  readonly basis: string;
  readonly header: IntakeHeaderView;
  readonly groups: readonly LiveGroup<TodayItem<View>>[];
  readonly flash: { readonly id: number; readonly keys: readonly string[] } | null;
  readonly focus: { readonly id: number; readonly key: string } | null;
  readonly onRelease: () => void;
  readonly onReadingChange: (reading: boolean) => void;
  readonly onExpand: (runId: string) => void;
  readonly renderRow: (row: View) => ReactNode;
  /** 다음 쪽(더 이른 회차들)이 있으면 받기, 없으면 null이다. 끝에 닿으면 스스로 받는다(`LaneTail`). */
  readonly more: {
    readonly loading: boolean;
    readonly failed: boolean;
    readonly load: () => void;
  } | null;
  /** 다 받았을 때 목록 끝 문장 `오늘 새 공고는 여기까지예요`. */
  readonly endText: string;
  /** 다음 쪽을 이어 받았다. 끝 자리에 `맨 위로`를 둔다. */
  readonly extended: boolean;
  readonly empty: { readonly title: string; readonly action?: ReactNode };
  readonly className?: string;
}

const isMore = (item: TodayItem<unknown>): item is RunMoreView =>
  typeof item === 'object' && item !== null && (item as { kind?: string }).kind === 'more';

const FOCUSABLE = 'a[href], button:not([disabled])';

export function TodayLanePanel<View extends { readonly key: string }>({
  id,
  title,
  basis,
  header,
  groups,
  flash,
  focus,
  onRelease,
  onReadingChange,
  onExpand,
  renderRow,
  more,
  endText,
  extended,
  empty,
  className
}: TodayLanePanelProps<View>) {
  const titleId = `${id}-title`;
  const rows = groups.flatMap((group) => group.rows);
  const rowKeys = rows.filter((item) => !isMore(item)).map((item) => item.key);
  const scrollRef = useRef<HTMLDivElement>(null);
  // 더 받기를 누른 순간 보이던 줄. 받은 뒤 이 밖의 첫 줄로 초점을 옮긴다 — 누른 단추가 사라지면 초점이 문서 맨 앞으로 빠진다.
  const before = useRef<ReadonlySet<string> | null>(null);
  const loading = more?.loading === true || rows.some((item) => isMore(item) && item.loading);

  useEffect(() => {
    const seen = before.current;
    if (seen === null || loading) return;
    const target = rowKeys.find((key) => !seen.has(key));
    if (target === undefined) return;
    before.current = null;
    const slot = [...(scrollRef.current?.querySelectorAll<HTMLElement>('[data-key]') ?? [])].find(
      (element) => element.dataset.key === target
    );
    slot?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  }, [loading, rowKeys]);

  const remember = () => {
    before.current = new Set(rowKeys);
  };

  return (
    <section
      aria-labelledby={titleId}
      data-live-region=''
      className={cn('today-lane flex min-h-0 flex-col', className)}
    >
      {/* 흰 판은 칸 자리 안에서 따로 선다. 자리는 판 꼴이 정하고(두 칸 배치의 새 공고는 오른쪽 열 높이), 판은 내용만큼만 서다 자리에 닿으면
          안에서 스크롤한다 — 줄이 적은 날 빈 흰 판이 남지 않는다. */}
      <div className='today-lane-card flex min-h-0 flex-1 flex-col rounded-panel bg-panel px-2 pt-4 pb-2 shadow-panel'>
        <div className='today-lane-head flex min-h-12 shrink-0 items-start justify-between gap-3 bg-panel px-3 pb-2'>
          <div className='flex min-w-0 flex-col gap-0.5'>
            <h2 id={titleId} className='text-label font-bold text-ink-1'>
              {title}
            </h2>
            <p title={basis} className='truncate text-table text-ink-3'>
              {basis}
            </p>
          </div>
          <div className='flex h-chip shrink-0 items-center gap-2'>
            {header.waiting.kind === 'queued' ? (
              <Button variant='chip-brand' size='chip' onClick={onRelease}>
                {header.waiting.text}
              </Button>
            ) : null}
            {/* 건수가 바뀔 때만 글이 바뀐다. 칩이 같은 수를 말하는 동안은 눈에서만 감춘다. */}
            <p
              role='status'
              aria-atomic='true'
              className={cn(
                'text-table text-ink-2',
                header.waiting.kind === 'queued' ? 'sr-only' : 'max-sm:sr-only'
              )}
            >
              <span key={header.arrivedKey ?? 'none'}>{header.arrived}</span>
            </p>
          </div>
        </div>
        <div ref={scrollRef} className='today-lane-scroll min-h-0 flex-1'>
          {rows.length === 0 ? (
            <EmptyState title={empty.title} action={empty.action} />
          ) : (
            <LiveList<TodayItem<View>>
              label={title}
              className='today-list'
              groups={groups}
              rowKey={(item) => item.key}
              renderRow={(item) =>
                isMore(item) ? (
                  <RunMoreRow
                    item={item}
                    onExpand={(runId) => {
                      remember();
                      onExpand(runId);
                    }}
                  />
                ) : (
                  renderRow(item as View)
                )
              }
              flash={flash}
              focus={focus}
              onReadingChange={onReadingChange}
            />
          )}
          {rows.length === 0 ? null : (
            // 줄 수가 바뀌면 끝 자리를 새 요소로 세운다 — 옛 끝 자리가 새 줄에 밀려 내려가면 흔들림으로 센다.
            <LaneTail
              key={rows.length}
              more={more}
              scrollRef={scrollRef}
              endText={endText}
              extended={extended}
              onButtonLoad={remember}
            />
          )}
        </div>
      </div>
    </section>
  );
}
