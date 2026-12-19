/**
 * @module 책임: 결과 `내 공고` 표 틀(열 머리)과 즉시 반영 목록에 개찰일 묶음 머리·줄을 꽂는다. 줄이 끼어도 아래가 밀리지 않는 자리와
 * 넓은 창의 줄기 나눔은 `live-list`가 맡고, 이 틀은 줄기마다 열 머리를 하나씩 세운다(screen-system §4 흐름 꼴 B).
 */
'use client';

import type { CSSProperties } from 'react';

import { LiveList, streamCountOf } from '@/capabilities/live-intake';
import { PAST_VALUE_LABEL } from '@/entities/auction-ledger/utils/ledger-score-words';
import { cn } from '@/shared/lib/cn';

import type { LedgerGroupView, LedgerListItem } from '../utils/present-ledger-groups';
import { LedgerRow } from './ledger-row';
import './ledger-list.css';

export interface LedgerListProps {
  readonly label: string;
  readonly groups: readonly LedgerGroupView[];
  readonly arrived: ReadonlyMap<string, string | null>;
  /** 수집 표지를 읽은 서버 시각이다. 줄 표지 `N분 전 들어옴`이 이 시각으로 늙는다. */
  readonly asOf: string | null;
  readonly showBusiness: boolean;
  readonly focus: { readonly id: number; readonly key: string } | null;
  readonly onReadingChange: (reading: boolean) => void;
}

/** 넓은 창에서 나눌 수 있는 줄기 수의 상한이다. 7680 창에서 줄기 하나가 1080 이상으로 남는 수다(screen-system §4). */
const MAX_STREAMS = 6;

const COLUMNS = [
  { label: '개찰', business: false, right: false },
  { label: '학교', business: false, right: false },
  { label: '사업장', business: true, right: false },
  { label: '내 값', business: false, right: true },
  { label: '결과', business: false, right: false },
  { label: '낙찰 값', business: false, right: true },
  { label: '낙찰 업체', business: false, right: false },
  { label: PAST_VALUE_LABEL, business: false, right: false }
] as const;

function ColumnHead({
  copy,
  showBusiness
}: {
  readonly copy: number;
  readonly showBusiness: boolean;
}) {
  // 둘째 줄기부터의 열 머리는 눈으로 줄기를 읽게 돕는 사본이다. 낭독에는 첫 머리 하나만 남긴다.
  const hidden = copy > 0;
  return (
    <div
      role={hidden ? undefined : 'row'}
      aria-hidden={hidden ? 'true' : undefined}
      className={cn(
        'ledger-cols ledger-list-head h-row px-(--spacing-cell-first) text-table text-ink-3',
        !showBusiness && 'ledger-cols-one'
      )}
    >
      {COLUMNS.filter((column) => showBusiness || !column.business).map((column) => (
        <span
          key={column.label}
          role={hidden ? undefined : 'columnheader'}
          className={cn(column.right && 'text-right')}
        >
          {column.label}
        </span>
      ))}
    </div>
  );
}

export function LedgerList({
  label,
  groups,
  arrived,
  asOf,
  showBusiness,
  focus,
  onReadingChange
}: LedgerListProps) {
  const heads = new Map(groups.map((group) => [group.key, group.head]));
  // 열 머리 사본도 목록과 같은 줄기 수로 선다(--n{k}). 목록이 짧으면 넓은 창에서도 줄기가 적다(live-list와 같은 계산).
  const slotCount = groups.reduce((sum, group) => sum + group.rows.length + 1, 0);
  const streamVars: Record<string, string> = {};
  for (let k = 2; k <= MAX_STREAMS; k += 1)
    streamVars[`--n${k}`] = String(streamCountOf(slotCount, k));
  return (
    <div
      role='table'
      aria-label={label}
      className='ledger-streams mt-2'
      style={streamVars as CSSProperties}
    >
      <div className='ledger-list-heads'>
        {Array.from({ length: MAX_STREAMS }, (_unused, copy) => (
          <ColumnHead key={copy} copy={copy} showBusiness={showBusiness} />
        ))}
      </div>
      <LiveList<LedgerListItem>
        semantics='rowgroup'
        className='ledger-list'
        streams={MAX_STREAMS}
        // 접은 개찰 전 한 줄은 오늘 묶음의 끝이라 앞 줄과 같은 줄기에 남긴다.
        keepWithPrevious={(row) => row.continued || row.kind === 'fold'}
        groups={groups}
        rowKey={(row) => row.key}
        renderRow={(row) =>
          row.kind === 'fold' ? (
            // 열 칸이 없는 줄이라 칸 하나짜리 줄로 읽힌다(core9 `sep` 줄).
            <div
              role='row'
              data-slot='ledger-fold'
              className='flex h-full items-center px-(--spacing-cell-first) text-table font-semibold text-ink-3 tabular-nums'
            >
              <span role='cell' aria-colspan={showBusiness ? 8 : 7}>
                {row.text}
              </span>
            </div>
          ) : (
            <LedgerRow
              row={row}
              asOf={asOf}
              arrivedAt={arrived.get(row.key) ?? null}
              showBusiness={showBusiness}
            />
          )
        }
        renderHead={(group, { continued }) => {
          const head = heads.get(group.key);
          if (head === undefined) return null;
          return (
            <div
              role={continued ? undefined : 'row'}
              className='flex h-full items-end gap-2 px-(--spacing-cell-first) pb-1.5 text-label font-bold text-ink-1'
            >
              <span
                role={continued ? undefined : 'rowheader'}
                className='flex min-w-0 items-baseline gap-2'
              >
                <span className='shrink-0'>{head.title}</span>
                {head.count === '' ? null : (
                  <span className='shrink-0 text-table font-medium text-ink-3'>{head.count}</span>
                )}
                {head.summary === '' ? null : (
                  <span className='truncate text-table font-medium text-ink-3'>{head.summary}</span>
                )}
              </span>
            </div>
          );
        }}
        // 결과 줄은 파랑으로 번쩍이지 않고 `방금 들어옴` 글만 붙는다(core9 fixes-1 B).
        flash={null}
        focus={focus}
        onReadingChange={onReadingChange}
      />
    </div>
  );
}
