/** 시계 칸의 순수 함수 시험이 쓰는 마감 전 공고와 요약이다. 이름과 번호는 지어낸 것이고 오늘은 2026-11-23(월) 10:42다(`home.ts`). */
import type { OpenAuction, OpenAuctionSummaryV1Response } from '@/api/auctions';
import type { MyHomeClosingRowWire, MyHomeRowWire } from '@eatbid/contracts/api/v2/me';
import { instantMilliseconds, kstDateDays, kstDateTextOfDays } from '@/shared/lib/instant-clock';

const HOUR = 60;
const DAY = 24 * HOUR;

const pad = (value: number) => String(value).padStart(2, '0');

/** 1970-01-01부터 센 분을 응답의 시각 글로 바꾼다. */
const instantText = (minutes: number) => {
  const ofDay = minutes % DAY;
  return `${kstDateTextOfDays(Math.floor(minutes / DAY))}T${pad(Math.floor(ofDay / HOUR))}:${pad(ofDay % HOUR)}:00Z`;
};

/** 한국 시각의 시와 분을 응답의 시각으로 바꾼다. */
export const kst = (hour: number, minute = 0, day = '2026-11-23') =>
  instantText(kstDateDays(day) * DAY + (hour - 9) * HOUR + minute);

const hourBefore = (instant: string) => instantText(instantMilliseconds(instant) / 60_000 - HOUR);

/** 내가 넣은 줄에 마감 시각을 붙인다. 따로 주지 않으면 개찰 한 시간 전이다. */
export const closingRow = (
  row: MyHomeRowWire,
  closesAt = hourBefore(row.openedAt)
): MyHomeClosingRowWire => ({ ...row, closesAt });

/** 개찰 한 시간 전에 마감하는 공고다. */
export function openAuction(
  id: string,
  opensAt: string,
  over: Partial<OpenAuction> = {}
): OpenAuction {
  return {
    auctionAttemptId: id,
    title: '12월 급식 식재료 구매',
    organization: { organizationId: '900', label: '새봄초등학교', type: 'school' },
    itemLabel: '육류',
    opensAt,
    closesAt: hourBefore(opensAt),
    baseAmount: { amount: '6825160.00', currency: 'KRW' },
    ...over
  } as OpenAuction;
}

type Facets = NonNullable<OpenAuctionSummaryV1Response['facets']>;

/** 시계가 읽는 칸만 채운 요약이다. */
export function daySummary({
  total,
  days = [],
  hours = {},
  floor88 = 0,
  floorUnknown = 0,
  build = '41'
}: {
  readonly total: number;
  readonly days?: Facets['closingDays'];
  /** 마감 시각마다의 수다. */
  readonly hours?: Readonly<Record<number, number>>;
  readonly floor88?: number;
  readonly floorUnknown?: number;
  /** 이 수를 센 공고 build다. */
  readonly build?: string;
}): OpenAuctionSummaryV1Response {
  return {
    meta: { asOf: kst(10, 42), openAuctionSnapshotBuild: { buildId: build } },
    totalCount: total,
    facets: {
      floorRates: [
        { floorRate: '90', count: total - floor88 },
        { floorRate: '88', count: floor88 }
      ],
      floorRateUnobserved: floorUnknown,
      closingDays: days,
      eligibilityAreas: [],
      eligibilitySidos: [],
      closingHours: {
        day: '2026-11-23',
        counts: Array.from({ length: 24 }, (_, hour) => hours[hour] ?? 0)
      }
    }
  } as unknown as OpenAuctionSummaryV1Response;
}
