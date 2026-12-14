/**
 * @module 책임: 넣을 공고 표 틀(열 머리)과 즉시 반영 목록에 마감 묶음 머리·줄을 꽂는다. 새 줄이 끼어도 아래가 밀리지 않는 자리 계산은
 * `live-list`가 맡는다.
 */
'use client';

import { LiveList } from '@/capabilities/live-intake';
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

export function WorkList({ groups, asOf, flash, focus, onReadingChange }: WorkListProps) {
  const heads = new Map(groups.map((group) => [group.key, group.head]));
  return (
    <div role='table' aria-label='넣을 공고' aria-describedby='work-list-caption' className='mt-2'>
      <p id='work-list-caption' className='sr-only'>
        마감 시각별 공고 목록
      </p>
      <div
        role='row'
        className='work-cols work-list-head h-row px-(--spacing-cell-first) text-table text-ink-3'
      >
        {COLUMNS.map((column, index) => (
          <span
            key={column}
            role='columnheader'
            className={cn(index === 2 || index === 3 ? 'text-right' : null)}
          >
            {column}
          </span>
        ))}
        <span role='columnheader'>
          <span className='sr-only'>eaT에서 열기</span>
        </span>
      </div>
      <LiveList<WorkRowView>
        semantics='rowgroup'
        className='work-list'
        groups={groups}
        rowKey={(row) => row.key}
        renderRow={(row) => <WorkRow row={row} asOf={asOf} />}
        renderHead={(group) => {
          const head = heads.get(group.key);
          if (head === undefined) return null;
          return (
            <div
              role='row'
              id={head.anchor}
              className='work-group-head flex h-full items-end gap-2 px-(--spacing-cell-first) pb-1.5 text-label font-bold text-ink-1'
            >
              <span role='rowheader' className='flex items-baseline gap-2'>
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
