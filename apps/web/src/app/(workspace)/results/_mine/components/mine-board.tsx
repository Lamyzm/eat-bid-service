/**
 * @module 책임: 결과 `내 공고` 판 하나를 조립한다 — 어느 읽기(장부 쪽·사업장·수집 표지·즉시 반영 줄)를 어느 칸(판 머리의 수집 글·
 * 멈춤, 머리 개표판 또는 답 상자, 달 칩·사업장 고르기·결과 칩 한 줄, 목록, 다음 쪽)에 놓을지와 칸 사이 잇기(멈춤·읽는 중 붙들기)만 맡고, 그리기와 판정은
 * 자식과 표시 모델이 한다(확정 시안 core9 result.html).
 */
'use client';

import type {
  MyAuctionLedgerRowWire,
  MyAuctionLedgerV1Response
} from '@eatbid/contracts/api/v1/me';
import { customerStateCopy } from '@eatbid/state-words';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';

import { myResultsQueries, type PrivateWorkspaceScope } from '@/api/account';
import {
  IntakeHeader,
  presentIntakeHeader,
  useIntakeStatus,
  usePause
} from '@/capabilities/live-intake';
import { Button, buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';

import type { ResultsConditionsControl } from '@/app/(workspace)/results/_hooks/use-results-conditions';
import {
  businessNameOf,
  shortFirmName,
  type ResultsBusiness
} from '@/app/(workspace)/results/_utils/present-results-businesses';
import { useBeforeOpeningNow } from '../hooks/use-before-opening-now';
import { useLedgerRows } from '../hooks/use-ledger-rows';
import { presentLedgerGroups } from '../utils/present-ledger-groups';
import { presentMineHead } from '../utils/present-mine-head';
import { presentOpeningBoard } from '../utils/present-opening-board';
import { BusinessFilter } from '@/app/(workspace)/results/_components/business-filter';
import { monthHref } from '@/app/(workspace)/results/_utils/results-search';
import { ResultsBoard } from '@/app/(workspace)/results/_components/results-board';
import { ResultsTop } from '@/app/(workspace)/results/_components/results-top';
import { LedgerList } from './ledger-list';
import { MineHero } from './mine-hero';
import { MonthTabs } from './month-tabs';
import { OpeningBoard } from './opening-board';
import { ResultChips } from './result-chips';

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
  const before = response.beforeOpening?.rows ?? [];
  const reloadLedger = useCallback(
    () =>
      void queryClient.refetchQueries({
        queryKey: myResultsQueries.ledger(scope, conditions).queryKey
      }),
    [queryClient, scope, conditions]
  );
  const liveWires = useMemo(
    () => live.rows.flatMap((row) => (row.kind === 'row' ? [row.wire] : [])),
    [live.rows]
  );
  const arrived = useMemo(
    () =>
      new Map(
        live.rows.flatMap((row) =>
          row.kind === 'row'
            ? [[`${row.wire.auctionId}-${row.wire.businessId}`, row.arrivedAt] as const]
            : []
        )
      ),
    [live.rows]
  );
  // `개찰 전`과 오늘은 수집 표지를 읽은 서버 시각으로 가른다. 표지를 아직 못 읽었으면 장부를 읽은 시각이다(브라우저 시계를 쓰지 않는다).
  const now = useBeforeOpeningNow({
    now: status?.asOf ?? response.meta.asOf,
    hold: pause.paused || reading,
    before,
    onOpened: reloadLedger
  });
  const head = presentMineHead(response);
  // 개표판은 그날 줄의 결과 말을 즉시 반영 줄로 덧씌운다 — 목록 줄이 바뀌었는데 판 모양이 장부를 다시 읽을 때까지 남지 않게.
  const liveResults = useMemo(
    () =>
      new Map(
        liveWires.map((wire) => [`${wire.auctionId}-${wire.businessId}`, wire.result] as const)
      ),
    [liveWires]
  );
  const openingDay = response.openingDay ?? null;
  const board =
    openingDay === null ? null : presentOpeningBoard({ day: openingDay, live: liveResults, now });
  // 개찰 전 칩은 이번 달에만 있다. 지난달 주소에 `result=before-opening`이 남아 있으면 칩 없이 고른 값이 되므로 전체로 읽는다.
  const chosen =
    conditions.result === 'before-opening' &&
    !head.chips.some((chip) => chip.value === 'before-opening')
      ? null
      : conditions.result;
  const mode = chosen === null ? 'all' : chosen === 'before-opening' ? 'before' : 'filtered';
  const picked = businesses.find((business) => business.id === conditions.businessIds[0]);
  const subject = picked === undefined || businesses.length < 2 ? null : shortFirmName(picked.name);
  const groups = presentLedgerGroups({
    rows: liveWires,
    before,
    mode,
    businessName: businessNameOf(businesses),
    now,
    businessOrder
  });
  // 넣은 공고가 하나도 없는 달은 결과가 난 줄도 개찰 전 줄도 없는 달이다. 이달 초에 개찰 전 줄만 있으면 빈 달이 아니다.
  const nothingPut = response.summary.total === 0 && (response.beforeOpening?.total ?? 0) === 0;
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
  const filtered = chosen !== null || conditions.businessIds.length > 0;

  return (
    <ResultsBoard
      label='내 공고'
      live
      outsidePass={response.pass.state === 'outside-pass'}
      aside={
        <IntakeHeader
          // 좁은 폭은 탭 아래 한 줄을 다 쓰고 왼쪽 글·오른쪽 멈춤으로 선다. 기본 두 줄 꼴이면 칩 자리가 비어 탭 아래가 뜬다.
          className='max-sm:basis-full max-sm:flex-row max-sm:items-center max-sm:justify-between'
          view={header}
          onTogglePause={togglePause}
          onRelease={live.release}
          // 비교할 수 없게 바뀐 장부는 같은 조건으로 다시 읽는다. 새 응답이 오면 쌓은 줄과 기다림 칩이 함께 비워진다.
          onReload={reloadLedger}
        />
      }
    >
      <ResultsTop
        // 개표판이 있으면 머리를 그것으로 키운다(#1143, 시안 A). 달 숫자는 아래 결과 칩이 그대로 센다. 그날 줄이 없는 달은 답 상자다.
        stacked={board !== null}
        hero={
          board === null ? (
            <MineHero head={head} subject={subject} />
          ) : (
            <OpeningBoard view={board} showLines={businesses.length > 1} />
          )
        }
        conditions={
          <>
            <MonthTabs months={head.months} businessIds={conditions.businessIds} />
            {businesses.length > 1 ? (
              <BusinessFilter
                businesses={businesses}
                selected={conditions.businessIds[0] ?? null}
                onChange={control.setBusiness}
              />
            ) : null}
            {/* 넣은 공고가 없는 달은 거를 것이 없어 0건 칩 줄을 세우지 않는다(시안 R3 빈 달). */}
            {nothingPut && chosen === null ? null : (
              <ResultChips chips={head.chips} value={chosen} onChange={control.setResult} />
            )}
          </>
        }
      />
      {!filtered && nothingPut ? (
        // 넣은 공고가 없는 달은 달 이름으로 말하고 앞 달로 건너가게 한다(시안 R3 빈 달). `이번 달`로 말하면 지난달에 틀린다.
        // 달 초에는 넣은 공고가 없는 날이 많아 첫 화면이 빈 칸으로 끝나지 않게 내 지역 다른 공고로도 이어 준다(2026-12-19 사장님 제보).
        <div className='mt-4'>
          <EmptyState
            title={`${head.monthLabel}에 넣은 공고가 없어요`}
            description='대신 내 지역 공고가 몇 %에 낙찰됐는지 볼 수 있어요'
            action={
              // 설명 문장과 짝인 단추가 주 행동이다. 앞 달 단추는 그 뒤에 한 단계 약하게 둔다.
              <div className='flex flex-wrap gap-2'>
                <Link href='/results/others' className={buttonVariants()}>
                  내 지역 다른 공고 보기
                </Link>
                {head.previous === null ? null : (
                  <Link
                    href={monthHref(head.previous.month, conditions.businessIds)}
                    className={buttonVariants({ variant: 'secondary' })}
                  >
                    {head.previous.label} 결과 보기
                  </Link>
                )}
              </div>
            }
          />
        </div>
      ) : groups.length === 0 ? (
        <div className='mt-4'>
          <EmptyState
            title={
              customerStateCopy(filtered ? 'block.empty.work-filtered' : 'block.empty.results')
                .title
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
          // 개찰 전 칩을 고른 목록에는 즉시 반영 줄이 서지 않는다 — 들어온 줄로 초점을 옮기면 그려지지 않은 줄을 가리킨다.
          focus={mode === 'before' ? null : live.focus}
          onReadingChange={setReading}
        />
      )}
      {/* 다음 쪽은 개찰한 줄의 쪽이라 개찰 전 칩을 고른 목록에는 두지 않는다 — 눌러도 목록이 바뀌지 않는다. */}
      {more === null || mode === 'before' ? null : (
        <div className='flex justify-center pt-3 pb-1'>
          <Button variant='secondary' disabled={more.loading} onClick={more.load}>
            더 보기
          </Button>
        </div>
      )}
    </ResultsBoard>
  );
}
