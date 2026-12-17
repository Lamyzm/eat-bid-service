/**
 * @module 책임: 넣은 값 그림의 크게 보기 판 — 학교 지난 공고 그림과 같은 판(`ChartExpand`)과 개찰일 가로 확대(끌기·휠·`−`/`+`/전체 보기) — 을
 * 잇는다. 그림은 화면 안 그림과 같은 `FirmValueCanvas`다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { dayText } from '@eatbid/state-words';

import { formatCount } from '@/shared/lib/number-format';
import { ChartExpand, EXPAND_PLOT_MIN_PX } from '@/shared/ui/plot/chart-expand';
import { useZoomDomain, type XDomain, ZoomLayer } from '@/shared/ui/plot/zoom-layer';

import type { FirmValuesView } from '@/app/(workspace)/firms/[supplierPartyId]/_values/utils/present-firm-values';
import { FirmValueCanvas } from './firm-value-canvas';

/** 그림 칸 안쪽 여백(px)이다 — 가로 눈금은 왼쪽 4부터 옆 분포·눈금 칸 앞까지다(`firm-value-canvas`). */
const INSET = { left: 4, right: 150 } as const;
/** 가장 좁게 볼 기간(날 수, 2주)이다. */
const MIN_SPAN_DAYS = 14;
/** 판 안에서 바꾸는 검색 값이 없다. 범위 칩은 주소 링크라 판을 열기 전에 고른다. */
const KEEP = { keys: [], shallow: true } as const;
const EPOCH = Temporal.PlainDate.from('1970-01-01');

function dateOf(day: number, today: Temporal.PlainDate): string {
  return dayText(EPOCH.add({ days: Math.round(day) }), today);
}

export function FirmValueExpand({
  firmName,
  view,
  today
}: {
  readonly firmName: string;
  readonly view: FirmValuesView;
  /** 날짜 글의 기준 날이다(응답 시각, KST). */
  readonly today: string;
}) {
  const full: XDomain = [view.from, view.to];
  const zoom = useZoomDomain(full, MIN_SPAN_DAYS);
  const [start, end] = zoom.domain;
  const day = Temporal.PlainDate.from(today);
  const shown = view.points.filter((point) => point.at >= start && point.at <= end).length;
  return (
    <ChartExpand
      title={`${firmName}가 넣은 값`}
      zoom={zoom}
      rangeText={`${dateOf(start, day)} ~ ${dateOf(end, day)} 개찰, ${formatCount(shown)}`}
      keep={KEEP}
      band={null}
    >
      <ZoomLayer zoom={zoom} inset={INSET}>
        <FirmValueCanvas
          view={view}
          from={start}
          to={end}
          fill={{ minHeight: EXPAND_PLOT_MIN_PX }}
        />
      </ZoomLayer>
    </ChartExpand>
  );
}
