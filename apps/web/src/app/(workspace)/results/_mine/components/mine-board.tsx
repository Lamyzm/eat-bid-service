/**
 * @module 책임: 결과 `내 공고` 판 하나를 조립한다 — 어느 읽기(장부 쪽·오늘 띠·사업장·수집 표지·즉시 반영 줄)를 어느 칸(답 상자·오늘 띠·
 * 달 탭·사업장 고르기·결과 칩·목록·다음 쪽)에 놓을지와 칸 사이 잇기(멈춤·읽는 중 붙들기)만 맡고, 그리기와 판정은 자식과 표시 모델이 한다.
 *
 * 띠와 목록이 같은 즉시 반영 줄을 읽으므로(명단이 들어오면 띠 점도 바뀐다) 그 상태의 주인을 이 판 하나로 둔다.
 */
'use client';

import type { MyAuctionLedgerRowWire, MyAuctionLedgerV1Response } from '@eatbid/contracts/api/v1/me';
import { customerStateCopy } from '@eatbid/state-words';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { myResultsQueries, type PrivateWorkspaceScope } from '@/api/account';
import { IntakeHeader, presentIntakeHeader, useIntakeStatus, usePause } from '@/capabilities/live-intake';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

import type { ResultsConditionsControl } from '@/app/(workspace)/results/_hooks/use-results-conditions';
import {
  businessNameOf,
  type ResultsBusiness
} from '@/app/(workspace)/results/_utils/present-results-businesses';
import { useLedgerRows } from '../hooks/use-ledger-rows';
import { useTodayRows } from '../hooks/use-today-rows';
import { presentLedgerGroups } from '../utils/present-ledger-groups';
import { presentMineHead } from '../utils/present-mine-head';
import { presentTodayBand } from '../utils/present-today-band';
import { BusinessFilter } from '@/app/(workspace)/results/_components/business-filter';
import { LedgerList } from './ledger-list';
import { MineHero } from './mine-hero';
import { MonthTabs } from './month-tabs';
import { ResultChips } from './result-chips';
import { TodayBand } from './today-band';

export function MineBoard({
  scope,
  control,
  response,
  rows,
  businesses,
  more
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly control: ResultsConditionsControl;
  readonly response: MyAuctionLedgerV1Response;
  readonly rows: readonly MyAuctionLedgerRowWire[];
  readonly businesses: readonly ResultsBusiness[];
  readonly more: { readonly loading: boolean; readonly load: () => void } | null;
}) {
  const { conditions } = control;
  const intake = useIntakeStatus();
  const status = intake.kind === 'ready' ? intake.status : null;
  const pause = usePause();
  const queryClient = useQueryClient();
  const [reading, setReading] = useState(false);
  const businessOrder = useMemo(
    () => new Map(businesses.map((business, index) => [business.id, index])),
    [businesses]
  );
  const live = useLedgerRows({
    scope,
    conditions,
    rows,
    businessOrder,
    buildId: status?.visible.roundSummaryBuildId ?? null,
    polledAt: status?.asOf ?? null,
    hold: pause.paused || reading
  });
  const liveWires = useMemo(
    () => live.rows.flatMap((row) => (row.kind === 'row' ? [row.wire] : [])),
    [live.rows]
  );
  const arrived = useMemo(
    () => new Map(live.rows.flatMap((row) => (row.kind === 'row' ? [[`${row.wire.auctionId}-${row.wire.businessId}`, row.arrivedAt] as const] : []))),
    [live.rows]
  );
  const todayRows = useTodayRows(scope, conditions, liveWires);
  // `개찰 전`과 오늘은 수집 표지를 읽은 서버 시각으로 가른다. 표지를 아직 못 읽었으면 장부를 읽은 시각이다(브라우저 시계를 쓰지 않는다).
  const now = status?.asOf ?? response.meta.asOf;
  const head = presentMineHead(response);
  const groups = presentLedgerGroups({ rows: liveWires, businessName: businessNameOf(businesses), now });
  const header = presentIntakeHeader({
    noun: '결과',
    lane: 'results',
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
  const filtered = conditions.result !== null || conditions.businessIds.length > 0;

  return (
    <section
      aria-label='내 공고'
      data-live-region=''
      data-outside-pass={response.pass.state === 'outside-pass' || undefined}
      className='rounded-panel bg-panel px-3 pt-3 pb-2 shadow-panel max-sm:px-1'
    >
      <MineHero
        head={head}
        band={
          <TodayBand
            view={todayRows === null ? null : presentTodayBand(todayRows, now)}
            intake={
              <IntakeHeader
                className='max-sm:basis-full max-sm:flex-row max-sm:items-center max-sm:justify-between'
                view={header}
                onTogglePause={togglePause}
                onRelease={live.release}
                // 비교할 수 없게 바뀐 장부는 같은 조건으로 다시 읽는다. 새 응답이 오면 쌓은 줄과 기다림 칩이 함께 비워진다.
                onReload={() =>
                  void queryClient.refetchQueries({
                    queryKey: myResultsQueries.ledger(scope, conditions).queryKey
                  })
                }
              />
            }
          />
        }
      />
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2 px-2 pt-3 pb-1 max-sm:px-1'>
        <MonthTabs months={head.months} businessIds={conditions.businessIds} />
        {businesses.length > 1 ? (
          <BusinessFilter
            businesses={businesses}
            selected={conditions.businessIds[0] ?? null}
            onChange={control.setBusiness}
          />
        ) : null}
        <ResultChips chips={head.chips} value={conditions.result} onChange={control.setResult} />
      </div>
      {groups.length === 0 ? (
        <div className='mt-4'>
          <EmptyState
            title={
              customerStateCopy(filtered ? 'block.empty.work-filtered' : 'block.empty.results').title
            }
            action={
              filtered ? (
                <Button variant='secondary' onClick={control.clear}>
                  조건 풀기
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <LedgerList
          label={`${head.heroLabel.replace(' 낙찰', '')} 개찰 결과`}
          groups={groups}
          arrived={arrived}
          asOf={status?.asOf ?? null}
          showBusiness={businesses.length > 1}
          focus={live.focus}
          onReadingChange={setReading}
        />
      )}
      {more === null ? null : (
        <div className='flex justify-center pt-3 pb-1'>
          <Button variant='secondary' disabled={more.loading} onClick={more.load}>
            100줄 더 보기
          </Button>
        </div>
      )}
    </section>
  );
}
