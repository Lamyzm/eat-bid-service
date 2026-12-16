/**
 * @module 책임: 오늘 개찰한 내 공고를 시각 축 위의 점 자리(개찰 시각별 칸, 칸 안 쌓임)와 범례 건수·지금 선 자리로 옮긴다(#975 A3).
 *
 * 점 하나는 공고 하나다. 사업장 여럿이 넣은 공고는 그중 가장 좋은 결과 하나로 선다 — 목록 날 머리의 공고 수와 점 수가 같아야 한다.
 * 띠는 결과 말과 시각만 보인다. 하한선을 0으로 삼는 분포나 값 자리 바늘은 두지 않는다(PDR-0021 결정 4).
 */
import type { MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { RowMarkKind } from '@/entities/row-mark/components/row-mark';
import { formatCount } from '@/shared/lib/number-format';

import { kstDay, kstTime } from '@/app/(workspace)/results/_utils/present-kst';

import { isBeforeOpening } from './present-ledger-row';

type BandKind = Extract<
  RowMarkKind,
  | 'my-win'
  | 'above-floor'
  | 'under-floor'
  | 'failed'
  | 'result-unknown'
  | 'roster-waiting'
  | 'before-opening'
>;

const RANK: readonly BandKind[] = [
  'my-win',
  'above-floor',
  'under-floor',
  'failed',
  'result-unknown',
  'roster-waiting',
  'before-opening'
];

const LABEL: Readonly<Record<BandKind, string>> = {
  'my-win': '낙찰',
  'above-floor': '하한 위',
  'under-floor': '하한미달',
  failed: '유찰',
  'result-unknown': '결과 모름',
  'roster-waiting': '명단 대기',
  'before-opening': '개찰 전'
};

/** 한 칸에 쌓는 점의 상한이다. 넘는 수는 칸 위에 `+N`으로 적는다 — 띠 높이를 날마다 같게 둔다. */
export const BAND_STACK = 4;

export interface BandColumn {
  readonly key: string;
  readonly time: string;
  /** 축 왼쪽 끝에서의 자리(0~100%). */
  readonly left: number;
  readonly marks: readonly BandKind[];
  readonly more: number;
}

export type TodayBandView =
  | { readonly kind: 'empty'; readonly text: string }
  | {
      readonly kind: 'dots';
      readonly title: string;
      readonly columns: readonly BandColumn[];
      readonly ticks: readonly { readonly label: string; readonly left: number }[];
      readonly now: number | null;
      readonly legend: readonly { readonly kind: BandKind; readonly text: string }[];
      /** 낭독기용 한 문장. 점은 눈에만 보인다. */
      readonly summary: string;
    };

function kindOf(row: MyAuctionLedgerRowWire, now: string): BandKind {
  switch (row.result) {
    case 'won':
      return 'my-win';
    case 'above-floor':
      return 'above-floor';
    case 'below-floor':
      return 'under-floor';
    case 'failed':
      return 'failed';
    case 'unknown':
      return 'result-unknown';
    case 'roster-pending':
      return isBeforeOpening(row, now) ? 'before-opening' : 'roster-waiting';
  }
}

function minuteOfDay(instant: string): number {
  const time = Temporal.Instant.from(instant).toZonedDateTimeISO('Asia/Seoul');
  return time.hour * 60 + time.minute;
}

export function presentTodayBand(
  rows: readonly MyAuctionLedgerRowWire[],
  now: string
): TodayBandView {
  const today = kstDay(now);
  const byAuction = new Map<string, { readonly opened: string; kind: BandKind }>();
  for (const row of rows) {
    if (kstDay(row.openedAt) !== today) continue;
    const kind = kindOf(row, now);
    const seen = byAuction.get(row.auctionId);
    if (seen === undefined) byAuction.set(row.auctionId, { opened: row.openedAt, kind });
    else if (RANK.indexOf(kind) < RANK.indexOf(seen.kind)) seen.kind = kind;
  }
  if (byAuction.size === 0) return { kind: 'empty', text: '오늘 개찰하는 내 공고는 없어요' };
  const notices = [...byAuction.values()];
  const minutes = notices.map((notice) => minuteOfDay(notice.opened));
  // 축은 8시~16시를 기본으로 두고 그 밖의 개찰이 있으면 시 단위로 넓힌다.
  const from = Math.min(8, Math.floor(Math.min(...minutes) / 60)) * 60;
  const to = Math.max(16, Math.ceil((Math.max(...minutes) + 1) / 60)) * 60;
  const place = (minute: number) => ((minute - from) / (to - from)) * 100;
  const columns = new Map<string, { time: string; minute: number; marks: BandKind[] }>();
  for (const notice of notices) {
    const time = kstTime(notice.opened);
    const column = columns.get(time) ?? { time, minute: minuteOfDay(notice.opened), marks: [] };
    column.marks.push(notice.kind);
    columns.set(time, column);
  }
  const counts = RANK.map(
    (kind) => [kind, notices.filter((notice) => notice.kind === kind).length] as const
  );
  const nowMinute = minuteOfDay(now);
  // 명단 대기와 개찰 전은 같은 점선 원이다(core9 결정 4). 범례에서 같은 모양 둘이 따로 서면 가를 수 없어 한 항목으로 묶는다.
  const waiting = counts.filter(([kind, count]) => count > 0 && (kind === 'roster-waiting' || kind === 'before-opening'));
  const legend = [
    ...counts
      .filter(([kind, count]) => count > 0 && kind !== 'roster-waiting' && kind !== 'before-opening')
      .map(([kind, count]) => ({ kind, text: `${LABEL[kind]} ${count}` })),
    ...(waiting.length === 0
      ? []
      : [{ kind: waiting[0]?.[0] ?? 'roster-waiting', text: waiting.map(([kind, count]) => `${LABEL[kind]} ${count}`).join(' · ') }])
  ];
  return {
    kind: 'dots',
    title: `오늘 개찰 ${formatCount(notices.length)}`,
    columns: [...columns.values()]
      .toSorted((left, right) => left.minute - right.minute)
      .map((column) => {
        const marks = column.marks.toSorted(
          (left, right) => RANK.indexOf(left) - RANK.indexOf(right)
        );
        return {
          key: column.time,
          time: column.time,
          left: place(column.minute),
          marks: marks.slice(0, BAND_STACK),
          more: Math.max(0, marks.length - BAND_STACK)
        };
      }),
    ticks: Array.from({ length: (to - from) / 60 + 1 }, (_unused, index) => ({
      label: `${from / 60 + index}시`,
      left: place(from + index * 60)
    })),
    now: nowMinute < from || nowMinute > to ? null : place(nowMinute),
    legend,
    summary: `오늘 개찰 공고 ${notices.length}건 중 ${counts.filter(([, count]) => count > 0).map(([kind, count]) => `${LABEL[kind]} ${count}건`).join(', ')}`
  };
}
