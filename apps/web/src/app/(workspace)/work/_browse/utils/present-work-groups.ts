/**
 * @module 책임: 넣을 공고 줄을 마감 묶음(오늘은 마감 시각, 내일부터는 마감일)으로 나누고, 마감이 지난 줄을 빼고, 같은 학교가 이어지는 줄과
 * 줄 글(품목·하한율·기초금액)을 표시 모델로 만든다.
 *
 * 마감 지남은 서버 목록이 아니라 화면 시각으로 판정한다(03-work §3.1) — 목록은 수집 회차마다 바뀌지만 마감은 분마다 지난다. 시각은 브라우저
 * 시계가 아니라 수집 표지를 읽은 서버 시각(`now`)이다. 묶음과 시각은 KST로 정한다 — eaT 마감은 KST이고, 기기 시간대를 따르면 해외에서 연
 * 화면이 하루를 다르게 묶는다.
 */
import type { BidBoardRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { EatNotice } from '@/capabilities/open-in-eat';
import { summarizeItemLabel } from '@/entities/item/item-label';
import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';
import { formatCount, formatTimeLeft, formatWon, isTimeLeftSoon } from '@/shared/lib/number-format';

import {
  presentBusinessValues,
  type RowValues,
  type WorkBusiness
} from './present-business-values';

const KST = 'Asia/Seoul';
const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

/** 화면이 들고 있는 줄이다. `arrivedAt`은 바뀐 줄 읽기가 준 처음 보인 시각이고, 첫 목록의 줄은 null이다. */
export interface WorkRow {
  readonly wire: BidBoardRowWire;
  readonly arrivedAt: string | null;
}

export interface WorkRowView {
  readonly key: string;
  readonly href: AuctionRoute;
  readonly school: string;
  /** 바로 위 줄과 같은 학교다. 이름 대신 `└`를 보이고 이름은 숨은 글로 읽힌다. */
  readonly continued: boolean;
  readonly item: string;
  /** 품목이 여럿이라 접었을 때의 전체 글이다. */
  readonly itemFull: string | null;
  readonly floor: string;
  readonly base: string;
  readonly eatNotice: EatNotice;
  readonly values: RowValues;
  readonly arrivedAt: string | null;
}

export interface WorkGroupHead {
  /** 막대에서 묶음으로 가는 주소 조각의 id다. */
  readonly anchor: string;
  readonly title: string;
  readonly count: string;
  /** 오늘 첫 묶음에만 붙는 남은 시간이다. */
  readonly due: { readonly text: string; readonly soon: boolean } | null;
}

export interface WorkGroupView {
  readonly key: string;
  readonly hasHead: true;
  readonly head: WorkGroupHead;
  readonly rows: readonly WorkRowView[];
}

export interface WorkGroupsInput {
  readonly rows: readonly WorkRow[];
  /** 지금 시각(서버가 낸 수집 표지 시각). 이보다 먼저 마감한 줄은 뺀다. */
  readonly now: string;
  readonly businesses: readonly WorkBusiness[];
  readonly selectedBusinesses: readonly string[];
}

const pad = (value: number) => String(value).padStart(2, '0');

/** 마감 묶음이다. 오늘은 시각(`09:00`), 내일부터는 날짜(`2026-12-15`), 마감을 모르면 맨 끝 한 묶음이다. */
function bucketOf(
  closesAt: string | null,
  today: Temporal.PlainDate
): { key: string; order: string } {
  if (closesAt === null) return { key: 'unknown', order: '~' };
  const zoned = Temporal.Instant.from(closesAt).toZonedDateTimeISO(KST);
  const date = zoned.toPlainDate();
  if (Temporal.PlainDate.compare(date, today) === 0) {
    const time = `${pad(zoned.hour)}:${pad(zoned.minute)}`;
    return { key: `today-${time}`, order: `0${time}` };
  }
  return { key: `day-${date.toString()}`, order: `1${date.toString()}` };
}

function titleOf(key: string, today: Temporal.PlainDate): string {
  if (key === 'unknown') return '마감 시각 모름';
  if (key.startsWith('today-')) return `${key.slice('today-'.length)} 마감`;
  const date = Temporal.PlainDate.from(key.slice('day-'.length));
  const days = today.until(date, { largestUnit: 'days' }).days;
  const day = date.month === today.month ? `${date.day}일` : `${date.month}월 ${date.day}일`;
  return `${days === 1 ? '내일 ' : ''}${day}(${WEEKDAYS[date.dayOfWeek - 1]}) 마감`;
}

/** `53500000.00` → `53500000`. 기초금액은 원 단위라 소수부가 늘 0이고, 그대로 두면 `원` 앞에 `.00`이 붙는다. */
function wholeWon(amount: string): string {
  return amount.split('.')[0] ?? amount;
}

/** 하한율은 `90%`처럼 뒤 0을 떼어 보인다. 기초금액 대비 값과 섞이지 않게 소수 셋을 쓰지 않는다. */
function floorText(row: BidBoardRowWire): string {
  if (row.floorRate === null) return '–';
  return `${row.floorRate.value.replace(/\.?0+$/, '')}%`;
}

function rowView(row: WorkRow, previous: WorkRow | null, input: WorkGroupsInput): WorkRowView {
  const wire = row.wire;
  const school = wire.organizationLabel ?? '기관 이름 모름';
  const item = summarizeItemLabel(wire.itemLabel ?? '품목 모름');
  return {
    key: wire.auctionId,
    href: buildAuctionRoute({ auctionId: wire.auctionId }),
    school,
    // 기관 id가 계약에 없어 이름으로 잇는다 — 표시 묶음일 뿐 정체성으로 쓰지 않는다. 이름을 모르는 줄끼리는 같은 기관인지 알 수 없어 잇지 않는다.
    continued:
      previous !== null &&
      wire.organizationLabel !== null &&
      previous.wire.organizationLabel === wire.organizationLabel,
    item: item.text,
    itemFull: item.full,
    floor: floorText(wire),
    base: wire.baseAmount === null ? '–' : formatWon(wholeWon(wire.baseAmount.amount)),
    eatNotice: {
      externalBidId: wire.externalBidId ?? null,
      displayBidNo: wire.displayBidNo,
      school
    },
    values: presentBusinessValues(
      wire.businessCells,
      input.businesses,
      input.selectedBusinesses,
      wire.valueModels
    ),
    arrivedAt: row.arrivedAt
  };
}

/** 줄은 서버가 마감 순으로 준다. 같은 묶음 안 차례는 그대로 둔다 — 화면이 다시 정렬하면 새 줄이 끼는 자리가 서버 순서와 어긋난다. */
export function presentWorkGroups(input: WorkGroupsInput): readonly WorkGroupView[] {
  const now = Temporal.Instant.from(input.now);
  const today = now.toZonedDateTimeISO(KST).toPlainDate();
  const buckets = new Map<string, { order: string; rows: WorkRow[] }>();
  for (const row of input.rows) {
    const closesAt = row.wire.closesAt;
    if (closesAt !== null && Temporal.Instant.compare(Temporal.Instant.from(closesAt), now) <= 0)
      continue;
    const bucket = bucketOf(closesAt, today);
    const entry = buckets.get(bucket.key) ?? { order: bucket.order, rows: [] };
    entry.rows.push(row);
    buckets.set(bucket.key, entry);
  }
  // 차례 글은 부호 단위로 견준다. localeCompare는 `~`를 숫자보다 앞에 두어 마감 모름 묶음이 맨 앞에 선다.
  const ordered = [...buckets.entries()].toSorted(([, left], [, right]) =>
    left.order < right.order ? -1 : left.order > right.order ? 1 : 0
  );
  return ordered.map(([key, bucket], index) => ({
    key,
    hasHead: true,
    head: {
      anchor: `due-${key}`,
      title: titleOf(key, today),
      count: formatCount(bucket.rows.length),
      due: index === 0 && key.startsWith('today-') ? dueOf(bucket.rows[0]!, now) : null
    },
    rows: bucket.rows.map((row, rowIndex) =>
      rowView(row, rowIndex === 0 ? null : bucket.rows[rowIndex - 1]!, input)
    )
  }));
}

function dueOf(row: WorkRow, now: Temporal.Instant): WorkGroupHead['due'] {
  if (row.wire.closesAt === null) return null;
  const left = now.until(Temporal.Instant.from(row.wire.closesAt), { largestUnit: 'hours' });
  return { text: formatTimeLeft(left), soon: isTimeLeftSoon(left) };
}
