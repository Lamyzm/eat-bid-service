/** @module 책임: 펼친 `아깝게 낙찰받지 못한 공고` 칸 — 점 그림과 정렬·배율·찍을 값, 고른 공고의 카드 — 을 잇는다. */
'use client';

import type { MyResultPeriodsV1Response } from '@eatbid/contracts/api/v1/me';
import { useMemo, useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { mergedMethod } from '@/entities/value-method/utils/selected-source';
import { Skeleton } from '@/shared/ui/skeleton';

import { NoticeCard } from '@/app/(workspace)/results/_components/notice-card';
import { EmptyNote, ReadSheet } from '@/app/(workspace)/results/_components/read-sheet';
import { Segments } from '@/app/(workspace)/results/_components/segments';
import { WideFull, WidePanel } from '@/app/(workspace)/results/_components/wide-full';
import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { TINY_GAP } from '@/app/(workspace)/results/_utils/gap';
import { periodName } from '@/app/(workspace)/results/_utils/period';
import { useNearNotice } from '../hooks/use-near-notice';
import { useNearPick } from '../hooks/use-near-pick';
import { usePointPeriods } from '../hooks/use-point-periods';
import {
  fullRows,
  orderedRows,
  PLOT_SCALE,
  withinReach,
  ZOOMS,
  type PlotOrder,
  type Zoom
} from '../utils/full-plot';
import type { Series } from '../utils/paint-scatter';
import { gapText } from '../utils/present-near';
import { AXIS_UNIT } from '../utils/scatter';
import { NearChart } from './near-chart';
import { SeriesChips } from './series-chips';

const ORDERS = [
  { value: 'day', label: '날짜순' },
  { value: 'near', label: '가까운 순' }
] as const;

type NearMiss = NonNullable<MyResultPeriodsV1Response['nearMiss']>;

/**
 * 받는 동안에도 받은 뒤에도 가장 긴 글(`longest`)의 폭을 차지한다. 글 길이에 따라 폭이 달라지면 두 사실이 한 줄과 두 줄을 오가는 폭에서 그림이 한 줄 내려간다.
 * 폭을 재는 글은 화면과 읽기 도구에 나오지 않는다.
 */
function HeldText({ text, longest }: { readonly text: string | null; readonly longest: string }) {
  return (
    <b
      data-longest={longest}
      className='inline-grid items-center before:invisible before:col-start-1 before:row-start-1 before:content-[attr(data-longest)] *:col-start-1 *:row-start-1'
    >
      {text === null ? <Skeleton className='h-[0.8em]' /> : <span>{text}</span>}
    </b>
  );
}

/** @param nearMiss 접은 칸이 이미 받은 숫자다. 접은 칸과 펼친 칸이 같은 수를 말한다. 새 기간의 수를 받는 동안 null이다. */
export default function NearFull({ nearMiss }: { readonly nearMiss: NearMiss['total'] | null }) {
  const { period } = usePeriod();
  const [order, setOrder] = useState<PlotOrder>('day');
  const [zoom, setZoom] = useState<Zoom>('2');
  const [picks, setPicks] = useState<ReadonlySet<Series>>(() => new Set(['mine']));
  const { sole } = useMethod();
  // 기간을 바꿔 합친 방식이 켜져 있으면 `eatbid 추천`을 켠 것으로 본다. 칩이 없는 점이 그림에 남지 않는다.
  const shown = useMemo(
    () =>
      new Set(
        [...picks].map((series) => (series === 'mine' ? series : mergedMethod(series, sole)))
      ),
    [picks, sole]
  );
  const state = usePointPeriods();
  const points = state.kind === 'ready' ? state.value.points : undefined;
  const rows = useMemo(() => {
    const ordered = points === undefined ? [] : orderedRows(fullRows(points), order);
    return order === 'near' ? withinReach(ordered, PLOT_SCALE[zoom]) : ordered;
  }, [points, order, zoom]);
  const picked = useNearPick(rows, nearMiss?.closest?.auctionId ?? null);
  const card = useNearNotice(rows, picked.index);
  const closestGap = nearMiss?.closest ? gapText(nearMiss.closest.gap.value) : null;
  return (
    <WideFull layout='duo'>
      <WidePanel
        corner='top'
        title={`${periodName(period)} 내 값과 낙찰값의 차이`}
        facts={
          <>
            <span className='flex items-center gap-1.5'>
              <span aria-hidden className='size-3 rounded-full bg-brand' />
              0.1%p 이내{' '}
              <HeldText
                text={nearMiss === null ? null : formatCount(nearMiss.within)}
                longest={formatCount(9999)}
              />
            </span>
            {nearMiss !== null && nearMiss.closest === null ? null : (
              <span>
                가장 가까운 공고 <HeldText text={closestGap} longest={TINY_GAP} />
              </span>
            )}
          </>
        }
        tools={
          <>
            <Segments label='차례' options={ORDERS} value={order} onPick={setOrder} />
            <Segments label='배율' options={ZOOMS} value={zoom} onPick={setZoom} />
          </>
        }
        bar={<SeriesChips shown={shown} sole={sole} onShow={setPicks} />}
      >
        <ReadSheet state={state} subject='공고'>
          {() =>
            rows.length === 0 ? (
              <EmptyNote>이 기간에는 낙찰값이 나온 공고가 없어요.</EmptyNote>
            ) : (
              <div className='flex h-full flex-col'>
                <NearChart
                  rows={rows}
                  scale={PLOT_SCALE[zoom]}
                  shown={shown}
                  order={order}
                  unit={AXIS_UNIT[period.kind]}
                  picked={picked}
                  pickedName={card.kind === 'ready' ? card.row.organization.label : null}
                />
                {/* 그림 아래에 둔다. 위에 두면 받은 뒤에 그림이 한 줄 내려간다. */}
                {points === undefined || points.total <= points.rows.length ? null : (
                  <p className='px-3 pt-2 text-label text-ink-2 tabular-nums'>
                    그림에는 최근 {formatCount(points.rows.length)}만 담았어요
                  </p>
                )}
              </div>
            )
          }
        </ReadSheet>
      </WidePanel>
      <NoticeCard state={state.kind === 'pending' ? state : card} />
    </WideFull>
  );
}
