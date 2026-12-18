/**
 * @module 책임: 결과 `내 공고` 화면을 조립한다 — 어느 읽기(장부 쪽·이번 달 장부·사업장·수집 표지·즉시 반영 줄)를 어느 칸(머리 판의 기준 줄과
 * `오늘 개찰` 줄, 내 공고 판)에 놓을지와 칸 사이 잇기(멈춤·읽는 중 붙들기·들어온 공고 강조와 초점)만 맡는다. 그리기와 판정은 자식과 표시
 * 모델이 한다.
 *
 * 머리의 오늘 줄과 목록이 같은 즉시 반영 줄을 읽으므로(명단이 들어오면 오늘 줄 숫자도 바뀐다) 그 상태의 주인을 이 판 하나로 둔다.
 */
'use client';

import type {
  MyAuctionLedgerRowWire,
  MyAuctionLedgerV1Response
} from '@eatbid/contracts/api/v1/me';
import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { myResultsQueries, type PrivateWorkspaceScope } from '@/api/account';
import { intakePoll } from '@/shared/lib/time-policy';
import {
  presentIntakeHeader,
  useIntakeStatus,
  usePause,
  useReading
} from '@/capabilities/live-intake';

import { ResultsHead } from '@/app/(workspace)/results/_components/results-head';
import type { ResultsConditionsControl } from '@/app/(workspace)/results/_hooks/use-results-conditions';
import {
  businessNameOf,
  type ResultsBusiness
} from '@/app/(workspace)/results/_utils/present-results-businesses';
import { resultHref } from '@/app/(workspace)/results/_utils/results-search';
import { useLedgerRows } from '../hooks/use-ledger-rows';
import { useTodayRows } from '../hooks/use-today-rows';
import { presentAuctions } from '../utils/present-auction';
import { presentMineHead } from '../utils/present-mine-head';
import { presentTodayLine } from '../utils/present-today-line';
import { MineCard } from './mine-card';
import { TodayLine } from './today-line';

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
  const { topRef, listRef } = useReading(setReading);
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
  const todayRows = useTodayRows(scope, conditions, liveWires);
  // 오늘과 기준 시각은 수집 표지를 읽은 서버 시각으로 가른다. 표지를 아직 못 읽었으면 장부를 읽은 시각이다(브라우저 시계를 쓰지 않는다).
  const now = status?.asOf ?? response.meta.asOf;
  const head = presentMineHead(response, now);
  const name = useMemo(() => businessNameOf(businesses), [businesses]);
  const auctions = useMemo(() => presentAuctions(liveWires, name), [liveWires, name]);
  const arrived = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of live.rows)
      if (row.kind === 'row' && row.arrivedAt !== null) map.set(row.wire.auctionId, row.arrivedAt);
    return map;
  }, [live.rows]);
  const arriving = useArriving(live.flash);
  useFocusArrived(live.focus);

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
  const today =
    todayRows === null
      ? null
      : presentTodayLine({ rows: todayRows, now, queued: live.queue.length });
  const togglePause = () => {
    // 다시 켜는 것은 사용자가 고른 일이라 기다리던 줄을 끼우고 초점을 그 공고로 옮긴다(02 §2.4).
    if (pause.paused) live.release();
    pause.toggle();
  };
  const pendingHref = resultHref('roster-pending', conditions.businessIds);

  return (
    <div data-live-region='' className='contents'>
      <ResultsHead tab='mine' meta={head.meta}>
        {head.latest ? (
          <TodayLine
            sentence={today?.sentence ?? ''}
            lane={header.lane}
            pending={
              today === null || today.pending === 0
                ? null
                : { count: today.pending, href: pendingHref }
            }
            waiting={
              header.waiting.kind === 'reload' || header.waiting.kind === 'outside'
                ? header.waiting
                : null
            }
            paused={pause.paused}
            queued={live.queue.length > 0}
            onTogglePause={togglePause}
            // 비교할 수 없게 바뀐 장부는 같은 조건으로 다시 읽는다. 새 응답이 오면 쌓은 줄과 기다림이 함께 비워진다.
            onReload={() =>
              void queryClient.refetchQueries({
                queryKey: myResultsQueries.ledger(scope, conditions).queryKey
              })
            }
          />
        ) : null}
      </ResultsHead>
      <MineCard
        control={control}
        head={head}
        response={response}
        auctions={auctions}
        businesses={businesses}
        arrived={arrived}
        arriving={arriving}
        asOf={status?.asOf ?? null}
        more={more}
        listRef={listRef}
        topRef={topRef}
      />
    </div>
  );
}

const EMPTY: ReadonlySet<string> = new Set();
/** 들어온 공고의 옅은 파랑(2초)을 숨은 탭처럼 움직임이 멈춘 때에도 거두는 시각이다. */
const SWEEP_AFTER: ElapsedMilliseconds = intakePoll.flashSweep;

/** 방금 끼운 공고 id다. 한 번 2초 돌고 거둔다. */
function useArriving(
  flash: { readonly id: number; readonly keys: readonly string[] } | null
): ReadonlySet<string> {
  const [shown, setShown] = useState<{
    readonly id: number;
    readonly ids: ReadonlySet<string>;
  } | null>(null);
  const flashId = flash?.id ?? null;
  if (flash !== null && shown?.id !== flash.id) {
    setShown({ id: flash.id, ids: new Set(flash.keys.map((key) => key.split('-')[0] ?? '')) });
  }
  useEffect(() => {
    if (flashId === null) return;
    const timer = setTimeout(
      () =>
        setShown((current) =>
          current?.id === flashId ? { id: flashId, ids: new Set() } : current
        ),
      SWEEP_AFTER
    );
    return () => clearTimeout(timer);
  }, [flashId]);
  return shown?.ids ?? EMPTY;
}


/** `다시 켜기`로 끼운 뒤 초점을 그 공고의 상세 링크로 옮긴다. 자동 반영은 초점을 옮기지 않는다. */
function useFocusArrived(focus: { readonly id: number; readonly key: string } | null) {
  useEffect(() => {
    if (focus === null) return;
    const auctionId = focus.key.split('-')[0] ?? '';
    const row = document.querySelector<HTMLElement>(
      `[data-slot='ledger-auction'][data-key='${CSS.escape(auctionId)}']`
    );
    const link = row?.querySelector<HTMLElement>('a[href]') ?? null;
    link?.scrollIntoView({ block: 'center' });
    link?.focus({ preventScroll: true });
  }, [focus]);
}
