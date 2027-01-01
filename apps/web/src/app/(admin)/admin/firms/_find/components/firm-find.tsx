/**
 * @module 책임: 읽은 업체 목록으로 묶음, 지역·품목, 조건, 결과 판을 조립한다. 고른 것은 모두 주소에 두어 업체 한 곳을 보고 돌아와도 그대로 나온다(#1676).
 */
'use client';

import { useRef } from 'react';

import type { OperatorFirmListV1Response } from '@/api/operator';
import type {
  FirmListChange,
  FirmListSearch
} from '@/app/(admin)/admin/firms/_utils/firm-list-search';

import { useFindView } from '../hooks/use-find-view';
import type { OccupiedRead } from '../hooks/use-occupied-places';
import {
  FIRST_CONDITIONS,
  changedConditions,
  headNote,
  reasonSwitches,
  type ReasonText
} from '../utils/conditions';
import { rowNote } from '../utils/row-note';
import { countedText, groupNote, periodName, setAsideText } from '../utils/rule-text';
import { ConditionSheet } from './condition-sheet';
import { FindHead } from './find-head';
import { FirmResults } from './firm-results';
import { GroupPicker } from './group-picker';
import { PlaceRail } from './place-rail';
import { ViewPicker } from './view-picker';

interface FirmFindProps {
  readonly response: OperatorFirmListV1Response;
  readonly period: NonNullable<OperatorFirmListV1Response['period']>;
  readonly occupied: OccupiedRead;
  readonly search: FirmListSearch;
  readonly onSearch: (change: FirmListChange) => void;
}

export function FirmFind({ response, period, occupied, search, onSearch }: FirmFindProps) {
  const { view, axis, names } = useFindView(response, occupied.places, search);
  const { rule } = response;
  const { group, place, shape } = view;
  const panel = useRef<HTMLElement>(null);
  const conditionTrigger = useRef<HTMLButtonElement>(null);
  const textOf: ReasonText = (reason) => setAsideText(reason, rule, names);
  const changed = changedConditions(view, search, textOf);
  const railHidden = shape === 'table';

  const places = (onPicked?: () => void) => (
    <PlaceRail
      view={view}
      onPlace={(key) => {
        onSearch({ place: key, q: null });
        onPicked?.();
        // 아래로 내려온 채 다른 곳을 고르면 그 목록의 처음이 보이게 올린다.
        const top = panel.current?.getBoundingClientRect().top ?? 0;
        if (top < 0) panel.current?.scrollIntoView({ block: 'start' });
      }}
      onRetryOccupied={occupied.retry}
    />
  );
  const viewPicker = <ViewPicker view={view} onShape={(next) => onSearch({ view: next })} />;

  return (
    <div className='@container/find grid gap-3'>
      <GroupPicker
        view={view}
        note={groupNote(response, group)}
        onGroup={(next) => onSearch({ group: next, q: null })}
      />
      <div
        className={
          railHidden
            ? undefined
            : 'grid items-start gap-3 @4xl/find:grid-cols-[18.5rem_minmax(0,1fr)]'
        }
      >
        {railHidden ? null : (
          <nav
            aria-label='지역·품목'
            className='sticky top-19 hidden max-h-[calc(100dvh-(--spacing(22)))] overflow-y-auto rounded-panel bg-panel p-2 shadow-panel @4xl/find:block'
          >
            {places()}
          </nav>
        )}
        <section
          ref={panel}
          aria-label='업체 목록'
          tabIndex={-1}
          className='@container/panel min-w-0 scroll-mt-19 rounded-panel bg-panel pb-2 shadow-panel outline-none'
        >
          <FindHead
            view={view}
            railHidden={railHidden}
            renderPlaces={places}
            note={headNote(view)}
            changed={changed}
            onUndo={(undo) => {
              onSearch(undo);
              conditionTrigger.current?.focus();
            }}
            conditions={
              <ConditionSheet
                view={view}
                reasons={reasonSwitches(view, search, textOf)}
                onChange={onSearch}
                onReset={changed.length === 0 ? null : () => onSearch(FIRST_CONDITIONS)}
                triggerRef={conditionTrigger}
                viewPicker={viewPicker}
              />
            }
            viewPicker={viewPicker}
          />
          <FirmResults
            // 다른 곳을 고르면 점 그래프에서 고른 업체를 잊는다.
            key={[group, place?.key].join('|')}
            view={view}
            axis={axis}
            rule={rule}
            periodName={periodName(period)}
            rows={search.rows}
            noteOf={(row) => rowNote(row, { mixed: view.mixed, occupied: occupied.places, textOf })}
            onSearch={onSearch}
            onWiden={(change) => {
              onSearch(change);
              panel.current?.focus({ preventScroll: true });
            }}
          />
        </section>
      </div>
      <p className='text-label text-ink-2 tabular-nums'>
        {countedText(period, response.lineage.computedAt, response.asOf)}
      </p>
    </div>
  );
}
