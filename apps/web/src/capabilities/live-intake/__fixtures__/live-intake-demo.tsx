/**
 * 시험 전용 조립: 화면(W2·R2)이 live-intake를 꽂는 꼴을 그대로 흉내 낸다 — 멈춤·읽는 중 붙들기·머리·목록·줄 표지. 표지 응답은 prop으로,
 * 바뀐 줄 읽기와 `ids=` 다시 읽기는 메모리 서버로 받는다. 단위 시험(happy-dom)과 Playwright 무대(실제 Chromium 배치)가 함께 쓴다.
 */
'use client';

import { queryOptions } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';

import type { IntakeStatusV1Response } from '@/api/intake';
import { ArrivedMark } from '../components/arrived-mark';
import { IntakeHeader } from '../components/intake-header';
import { LiveList } from '../components/live-list';
import { useLiveRows, type ArrivalRead } from '../hooks/use-live-rows';
import { usePause } from '../hooks/use-pause';
import type { LiveRowKeying } from '../utils/merge-rows';
import { presentIntakeHeader } from '../utils/present-intake-header';

export interface DemoRow {
  readonly id: string;
  readonly school: string;
  /** 목록 순서. 작을수록 위다. */
  readonly order: number;
  readonly area: string;
  readonly arrivedAt: string | null;
}

/** 바뀐 줄 읽기(sinceBuildId → 응답)와 목록 `ids=` 읽기를 흉내 내는 메모리 서버. */
export class DemoIntakeServer {
  readonly rows = new Map<string, DemoRow>();
  readonly arrivalsBySince = new Map<string, ArrivalRead>();
  readonly calls: string[] = [];

  arrivalsSince(since: string): ArrivalRead {
    this.calls.push(`arrivals:${since}`);
    const read = this.arrivalsBySince.get(since);
    if (read === undefined) throw new Error(`no arrivals since ${since}`);
    return read;
  }

  rowsByIds(ids: readonly string[]): readonly DemoRow[] {
    this.calls.push(`rows:${ids.join(',')}`);
    return ids.flatMap((id) => {
      const row = this.rows.get(id);
      return row === undefined ? [] : [row];
    });
  }

  /** `since`에서 `through`로 build가 바뀌며 줄이 들어왔다. */
  publish(since: string, through: string, asOf: string, rows: readonly DemoRow[]): void {
    for (const row of rows) this.rows.set(row.id, row);
    this.arrivalsBySince.set(since, {
      kind: 'rows',
      ids: rows.map((row) => row.id),
      throughBuildId: through,
      asOf
    });
  }

  tooMany(since: string, asOf: string): void {
    this.arrivalsBySince.set(since, { kind: 'reload', asOf });
  }
}

export function LiveIntakeDemo({
  server,
  status,
  initialRows,
  scope = '김해',
  onReload
}: {
  readonly server: DemoIntakeServer;
  readonly status: IntakeStatusV1Response | null;
  readonly initialRows: readonly DemoRow[];
  readonly scope?: string;
  readonly onReload: () => void;
}) {
  const pause = usePause();
  const [reading, setReading] = useState(false);
  const keying = useMemo<LiveRowKeying<DemoRow>>(
    () => ({
      keyOf: (row) => row.id,
      compare: (left, right) => left.order - right.order,
      inScope: (row) => row.area === scope
    }),
    [scope]
  );
  const arrivals = useCallback(
    (since: string) =>
      queryOptions({
        queryKey: ['demo', 'arrivals', since],
        queryFn: async () => server.arrivalsSince(since)
      }),
    [server]
  );
  const rowsByIds = useCallback(
    (ids: readonly string[]) =>
      queryOptions({
        queryKey: ['demo', 'rows', ids],
        queryFn: async () => server.rowsByIds(ids)
      }),
    [server]
  );
  const live = useLiveRows({
    initialRows,
    buildId: status?.visible.openAuctionBuildId ?? null,
    polledAt: status?.asOf ?? null,
    arrivals,
    rowsByIds,
    keying,
    hold: pause.paused || reading
  });
  const view = presentIntakeHeader({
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
    <section aria-label='넣을 공고' data-live-region='' className='w-full'>
      <IntakeHeader
        view={view}
        onTogglePause={togglePause}
        onRelease={live.release}
        onReload={onReload}
        clearConditions={<button type='button'>조건 지우기</button>}
      />
      <LiveList
        label='공고 목록'
        groups={[{ key: 'all', hasHead: false, rows: live.rows }]}
        rowKey={(row) => row.id}
        renderRow={(row) => (
          <div className='flex h-full items-center gap-3'>
            <a href={`#notice-${row.id}`}>{row.school}</a>
            <ArrivedMark arrivedAt={row.arrivedAt} asOf={status?.asOf ?? null} />
          </div>
        )}
        flash={live.flash}
        focus={live.focus}
        onReadingChange={setReading}
      />
      <p id='below-list'>아래 칸</p>
    </section>
  );
}
