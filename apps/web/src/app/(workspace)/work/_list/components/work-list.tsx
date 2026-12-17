/**
 * @module 책임: 넣을 공고 표 틀(열 머리)과 즉시 반영 목록에 마감 묶음 머리·줄을 꽂는다. 새 줄이 끼어도 아래가 밀리지 않는 자리 계산과
 * 넓은 창에서 줄기로 나누는 일은 `live-list`가 맡고, 이 틀은 줄기마다 열 머리를 하나씩 세운다.
 */
'use client';

import type { CSSProperties } from 'react';

import { LiveList, streamCountOf } from '@/capabilities/live-intake';
import { cn } from '@/shared/lib/cn';

import type { WorkGroupView, WorkRowView } from '../utils/present-work-groups';
import { WorkRow } from './work-row';
import './work-list.css';

export interface WorkListProps {
  readonly groups: readonly WorkGroupView[];
  /** 수집 표지를 읽은 서버 시각이다. 줄 표지 `N분 전 들어옴`이 이 시각으로 늙는다. */
  readonly asOf: string | null;
  readonly flash: { readonly id: number; readonly keys: readonly string[] } | null;
  readonly focus: { readonly id: number; readonly key: string } | null;
  readonly onReadingChange: (reading: boolean) => void;
}

const COLUMNS = ['학교', '품목', '하한율', '기초금액', '사업장 값'] as const;

/** 넓은 창에서 나눌 수 있는 줄기 수의 상한이다. 7680 창에서 줄기 하나가 1080 이상으로 남는 수다(screen-system §4). */
const MAX_STREAMS = 6;

function ColumnHead({ copy }: { readonly copy: number }) {
  // 둘째 줄기부터의 열 머리는 눈으로 줄기를 읽게 돕는 사본이다. 낭독에는 첫 머리 하나만 남긴다.
  const hidden = copy > 0;
  return (
    <div
      role={hidden ? undefined : 'row'}
      aria-hidden={hidden ? 'true' : undefined}
      className='work-cols work-list-head h-row px-(--spacing-cell-first) text-table text-ink-3'
    >
      {COLUMNS.map((column, index) => (
        <span
          key={column}
          role={hidden ? undefined : 'columnheader'}
          className={cn(index === 2 || index === 3 ? 'text-right' : null)}
        >
          {column}
        </span>
      ))}
      <span role={hidden ? undefined : 'columnheader'}>
        <span className='sr-only'>eaT에서 열기</span>
      </span>
    </div>
  );
}

export function WorkList({ groups, asOf, flash, focus, onReadingChange }: WorkListProps) {
  const heads = new Map(groups.map((group) => [group.key, group.head]));
  // 열 머리 사본도 목록과 같은 줄기 수로 선다(--n{k}). 목록이 짧으면 넓은 창에서도 줄기가 적다(live-list와 같은 계산).
  const slotCount = groups.reduce((sum, group) => sum + group.rows.length + 1, 0);
  const streamVars: Record<string, string> = {};
  for (let k = 2; k <= MAX_STREAMS; k += 1)
    streamVars[`--n${k}`] = String(streamCountOf(slotCount, k));
  return (
    <div
      role='table'
      aria-label='넣을 공고'
      aria-describedby='work-list-caption'
      className='work-streams mt-2'
      style={streamVars as CSSProperties}
    >
      <p id='work-list-caption' className='sr-only'>
        마감 시각별 공고 목록
      </p>
      <div className='work-list-heads'>
        {Array.from({ length: MAX_STREAMS }, (_unused, copy) => (
          <ColumnHead key={copy} copy={copy} />
        ))}
      </div>
      <LiveList<WorkRowView>
        semantics='rowgroup'
        className='work-list'
        streams={MAX_STREAMS}
        keepWithPrevious={(row) => row.continued}
        groups={groups}
        rowKey={(row) => row.key}
        renderRow={(row) => <WorkRow row={row} asOf={asOf} />}
        renderHead={(group, { continued }) => {
          const head = heads.get(group.key);
          if (head === undefined) return null;
          return (
            <div
              role={continued ? undefined : 'row'}
              id={continued ? undefined : head.anchor}
              className='work-group-head flex h-full items-end gap-2 px-(--spacing-cell-first) pb-1.5 text-label font-bold text-ink-1'
            >
              <span
                role={continued ? undefined : 'rowheader'}
                className='flex items-baseline gap-2'
              >
                {head.title}
                <span className='text-table font-medium text-ink-3'>{head.count}</span>
                {head.due === null ? null : (
                  <span
                    className={cn(
                      'text-table font-bold',
                      head.due.soon ? 'text-caution' : 'text-ink-1'
                    )}
                  >
                    {head.due.text}
                  </span>
                )}
              </span>
            </div>
          );
        }}
        flash={flash}
        focus={focus}
        onReadingChange={onReadingChange}
      />
    </div>
  );
}
