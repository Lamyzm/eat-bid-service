/**
 * @module 책임: 넣을 공고 판 하나를 조립한다 — 어느 읽기(조건·조건 건수·사업장·수집 표지·즉시 반영 줄)를 어느 칸(조건 단추·수집 머리·오늘 마감·
 * 목록)에 놓을지와 칸 사이 잇기(멈춤·읽는 중 붙들기·조건 지우기)만 맡고, 칸 그리기와 판정은 자식과 표시 모델이 한다.
 *
 * 머리·오늘 마감·목록이 같은 즉시 반영 상태를 읽으므로(새 줄이 오늘 마감 숫자와 막대도 바꾼다) 그 상태의 주인을 이 판 하나로 둔다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { workBoardQueries, type PrivateWorkspaceScope } from '@/api/account';
import {
  IntakeHeader,
  presentIntakeHeader,
  useIntakeStatus,
  usePause
} from '@/capabilities/live-intake';
import { formatCount } from '@/shared/lib/number-format';
import { EmptyState } from '@/shared/ui/empty-state';

import { useWorkBusinesses } from '../_hooks/use-work-businesses';
import { presentWorkAreas } from '../_utils/present-work-businesses';
import { ClearConditions } from '../_filters/components/clear-conditions';
import { WorkConditions } from '../_filters/components/work-conditions';
import { useWorkFacets } from '../_filters/hooks/use-work-facets';
import type { WorkConditionsControl } from '../_filters/hooks/use-work-conditions';
import { presentConditionSummary } from '../_filters/utils/present-condition-summary';
import { presentFacets } from '../_filters/utils/present-facets';
import { DueBars } from '../_today/components/due-bars';
import { TodayDue } from '../_today/components/today-due';
import { presentTodayDue } from '../_today/utils/present-today-due';
import { hasConditions } from '../_utils/work-search';
import type { WorkBoardResponse } from '../_list/hooks/use-work-board';
import { useWorkRows } from '../_list/hooks/use-work-rows';
import { presentWorkGroups } from '../_list/utils/present-work-groups';
import { WorkList } from '../_list/components/work-list';

export function WorkLiveBoard({
  scope,
  control,
  response
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly control: WorkConditionsControl;
  readonly response: WorkBoardResponse;
}) {
  const { conditions } = control;
  const intake = useIntakeStatus();
  const status = intake.kind === 'ready' ? intake.status : null;
  const pause = usePause();
  const queryClient = useQueryClient();
  const [reading, setReading] = useState(false);
  const areas = useMemo(() => response.businessAreas ?? [], [response]);
  const businesses = useWorkBusinesses(scope, areas);
  const workAreas = useMemo(() => presentWorkAreas(areas), [areas]);
  const facets = useWorkFacets(scope, conditions);
  const live = useWorkRows({
    scope,
    conditions,
    response,
    buildId: status?.visible.openAuctionBuildId ?? null,
    polledAt: status?.asOf ?? null,
    hold: pause.paused || reading
  });

  // 마감 지남은 수집 표지를 읽은 서버 시각으로 판정한다. 표지를 아직 못 읽었으면 목록을 읽은 시각이다(브라우저 시계를 쓰지 않는다).
  const now = status?.asOf ?? response.asOf;
  const rows = live.rows.flatMap((row) => (row.kind === 'row' ? [row.row] : []));
  const groups = presentWorkGroups({
    rows,
    now,
    businesses,
    selectedBusinesses: conditions.businessIds
  });
  const today = presentTodayDue(groups);
  const header = presentIntakeHeader({
    noun: '공고',
    lane: 'notices',
    status,
    showCollecting: false,
    batch: live.batch,
    queued: live.queue.length,
    outside: live.outsideKeys.length,
    reload: live.reload,
    paused: pause.paused
  });
  const togglePause = () => {
    // 다시 켜는 것은 사용자가 고른 일이라 기다리던 줄을 끼우고 초점을 그 줄로 옮긴다(02 §2.4).
    if (pause.paused) live.release();
    pause.toggle();
  };

  return (
    <section
      aria-labelledby='work-title'
      data-live-region=''
      className='rounded-panel bg-panel px-3 pt-4 pb-2 shadow-panel max-sm:px-1'
    >
      <div className='sticky top-0 z-10 -mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-t-panel bg-panel p-2'>
        <div className='flex min-w-0 flex-1 items-center gap-2 max-sm:basis-full'>
          <WorkConditions
            summary={presentConditionSummary({
              conditions,
              businesses,
              areas: workAreas,
              total: facets?.total ?? null
            })}
            groups={presentFacets({ facets, businesses, areas: workAreas, conditions })}
            onToggle={control.toggle}
          />
        </div>
        {/* 좁은 폭에서 부품은 두 줄 세로로 서는데 기다림 칩이 없으면 윗줄이 빈 채 높이만 먹는다. 한 줄로 펴 칩은 왼쪽, 수집 시각은 오른쪽에 둔다. */}
        <IntakeHeader
          className='max-sm:basis-full max-sm:flex-row max-sm:items-center max-sm:justify-between'
          view={header}
          onTogglePause={togglePause}
          onRelease={live.release}
          // 비교할 수 없게 바뀐 목록은 같은 조건으로 다시 읽는다. 새 응답이 오면 쌓은 줄과 기다림 칩이 함께 비워진다.
          onReload={() =>
            void queryClient.refetchQueries({
              queryKey: workBoardQueries.board(scope, conditions).queryKey
            })
          }
          clearConditions={
            hasConditions(conditions) ? <ClearConditions onClear={control.clear} /> : null
          }
        />
      </div>
      <TodayDue view={today} bars={<DueBars bars={today.bars} />} />
      {groups.length === 0 ? (
        <div className='mt-4'>
          <EmptyState
            title={
              customerStateCopy(
                hasConditions(conditions) ? 'block.empty.work-filtered' : 'block.empty.work'
              ).title
            }
            action={
              hasConditions(conditions) ? <ClearConditions onClear={control.clear} /> : undefined
            }
          />
        </div>
      ) : (
        <WorkList
          groups={groups}
          asOf={status?.asOf ?? null}
          flash={live.flash}
          focus={live.focus}
          onReadingChange={setReading}
        />
      )}
      {/* 목록 상한에 닿으면 늦게 마감하는 공고가 빠진다. 빠졌다는 사실을 숨기지 않고 좁힐 길을 말한다(계약 `truncated`). */}
      {response.truncated ? (
        <p className='px-2 pt-3 pb-1 text-label text-ink-3'>
          마감이 가까운 공고부터 {formatCount(response.rows.length)}까지만 보여 드려요. 조건을 더
          걸어 좁혀 보세요.
        </p>
      ) : null}
    </section>
  );
}
