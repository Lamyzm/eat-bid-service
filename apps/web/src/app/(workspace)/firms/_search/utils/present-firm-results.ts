/**
 * @module 책임: 업체 찾기 한 쪽 응답을 표 줄(업체 실명·주로 낸 지역·자주 넣은 학교·지난 1년 넣은 공고·낙찰·마지막 투찰)과 줄마다 조건 칸 열쇠
 * (지역 시도·마지막 투찰 때·낙찰 있음)로 바꾼다(#1005, #1110). 순서는 서버가 정한 그대로이고 묶음 나누기는 조건을 건 뒤 화면이 한다.
 */
import type { FirmSearchV1Response } from '@eatbid/contracts/api/v1/firms';
import { Temporal } from '@eatbid/domain';
import { dayText, timeText } from '@eatbid/state-words';

import {
  buildFirmRoute,
  buildFirmSearchRoute,
  type FirmRoute,
  type FirmSearchRoute
} from '@/routing/firm';
import { formatCount } from '@/shared/lib/number-format';

import { basisInstant } from '@/app/(workspace)/firms/_utils/basis-instant';

type Ready = Extract<FirmSearchV1Response, { state: 'ready' }>;

/** 조건 칸 셋이다. 값은 칸 이름 글 그대로이고, 줄마다 셋 가운데 하나씩 걸린다. */
export const AREA_UNKNOWN = '모름';
export const LAST_BID_GROUPS = ['7일 안', '30일 안', '30일 넘음'] as const;
export const WON_GROUPS = ['낙찰 있음', '낙찰 없음'] as const;

export interface FirmResultRowView {
  readonly key: string;
  readonly href: FirmRoute;
  readonly name: string;
  /** 이름이 검색어와 똑같은 업체다. 이런 줄이 서버 순서로 맨 앞에 모인다. */
  readonly sameName: boolean;
  /** 주로 낸 지역 글(`경남 양산시`)이다. 서버가 정하지 못했으면 `모름`이다. 소재지가 아니다. */
  readonly areaText: string;
  /** 지역 조건 칸(시도 `경남`, 정하지 못했으면 `모름`)이다. */
  readonly areaGroup: string;
  /** 마지막 투찰 조건 칸이다. 마지막 투찰을 모르면 null이라 그 조건을 하나라도 끄면 빠진다. */
  readonly lastGroup: (typeof LAST_BID_GROUPS)[number] | null;
  readonly wonGroup: (typeof WON_GROUPS)[number];
  /** 자주 넣은 학교 하나다. 지난 1년 넣은 공고가 없으면 null이다. */
  readonly school: string | null;
  readonly auctionText: string;
  readonly wonText: string;
  readonly lastBidText: string;
}

export interface FirmResultsView {
  /** 이 검색에 걸린 전체 업체 수다(쪽과 무관). */
  readonly totalCount: number;
  /** 그 가운데 이름이 검색어와 똑같은 업체 수다(쪽과 무관). */
  readonly sameNameCount: number;
  /** 이 쪽 줄이다. 조건은 이 줄 안에서만 건다. */
  readonly rows: readonly FirmResultRowView[];
  /** 다음 100곳으로 가는 주소다. 마지막 쪽이면 null이다. */
  readonly nextHref: FirmSearchRoute | null;
  /** 지역 조건 칸이다. 업체가 많은 시도 먼저, `모름`은 맨 뒤다. */
  readonly areaGroups: readonly string[];
  /** 판 아래 근거 한 줄(셈 범위와 기준 시각)이다. */
  readonly basisText: string;
  readonly empty: boolean;
}

const KST = 'Asia/Seoul';

/** 마지막 투찰일이다. 올해면 `12-11`, 다른 해면 `2025-03-08`이다(ui-words 날짜 꼴). 기준 날은 응답 시각이다 — 화면이 시계를 읽지 않는다. */
export function lastBidText(at: string | null, today: Temporal.PlainDate): string {
  if (at === null) return '–';
  return dayText(Temporal.Instant.from(at).toZonedDateTimeISO(KST).toPlainDate(), today);
}

/** 마지막 투찰이 오늘(응답 시각의 KST 날)에서 며칠 전인지로 칸을 고른다. */
function lastGroupOf(at: string | null, today: Temporal.PlainDate): FirmResultRowView['lastGroup'] {
  if (at === null) return null;
  const day = Temporal.Instant.from(at).toZonedDateTimeISO(KST).toPlainDate();
  const days = day.until(today, { largestUnit: 'day' }).days;
  return days <= 7 ? '7일 안' : days <= 30 ? '30일 안' : '30일 넘음';
}

/** eaT 지역 라벨 `경남/양산시`의 화면 글과 시도다. 라벨을 관측하지 못했으면 원천 코드를 그대로 보인다(이름을 지어내지 않는다). */
function areaOf(row: Ready['rows'][number]): { readonly text: string; readonly group: string } {
  const area = row.mainArea ?? null;
  if (area === null) return { text: AREA_UNKNOWN, group: AREA_UNKNOWN };
  if (area.label === null) return { text: `지역 코드 ${area.code}`, group: AREA_UNKNOWN };
  const [sido = area.label] = area.label.split('/');
  return { text: area.label.replaceAll('/', ' '), group: sido };
}

function rowView(row: Ready['rows'][number], today: Temporal.PlainDate): FirmResultRowView {
  const area = areaOf(row);
  return {
    key: row.supplierPartyId,
    href: buildFirmRoute({ supplierPartyId: row.supplierPartyId }),
    name: row.name,
    sameName: row.sameName,
    areaText: area.text,
    areaGroup: area.group,
    lastGroup: lastGroupOf(row.lastBidAt, today),
    wonGroup: row.recent.wonCount > 0 ? '낙찰 있음' : '낙찰 없음',
    school: row.recent.topOrganization?.name ?? null,
    auctionText: formatCount(row.recent.auctionCount),
    wonText: formatCount(row.recent.wonCount),
    lastBidText: lastBidText(row.lastBidAt, today)
  };
}

/**
 * 넣은 공고·낙찰은 지난 12달(이번 KST 달 포함) 수다. 기준 시각은 이 수가 담은 마지막 결과의 시각이다(AGENTS 7). 주로 낸 지역은 매일 만드는 build만
 * 읽으므로 이 시각을 따르지 않는다(ADR 0140).
 */
function basisOf(response: Ready, today: Temporal.PlainDate): string {
  const at = basisInstant(response.meta);
  const basis = at === null ? [] : [`${timeText(at.toZonedDateTimeISO(KST), today)} 기준`];
  return ['넣은 공고·낙찰은 최근 12달', ...basis].join(' · ');
}

/** 한 쪽을 그릴 꼴이다. 다음 쪽 주소는 검색어와 커서만 싣는다(다음 쪽은 하루 검색 횟수를 쓰지 않는다). */
export function presentFirmResults(q: string, response: Ready): FirmResultsView {
  const today = Temporal.Instant.from(response.meta.asOf).toZonedDateTimeISO(KST).toPlainDate();
  const rows = response.rows.map((row) => rowView(row, today));
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.areaGroup, (counts.get(row.areaGroup) ?? 0) + 1);
  const areaGroups = [...counts]
    .toSorted(
      ([left, leftCount], [right, rightCount]) =>
        Number(left === AREA_UNKNOWN) - Number(right === AREA_UNKNOWN) ||
        rightCount - leftCount ||
        left.localeCompare(right, 'ko')
    )
    .map(([group]) => group);
  return {
    totalCount: response.totalCount,
    sameNameCount: response.sameNameCount,
    rows,
    nextHref:
      response.nextCursor === null
        ? null
        : buildFirmSearchRoute({ q, cursor: response.nextCursor }),
    areaGroups,
    basisText: basisOf(response, today),
    empty: rows.length === 0
  };
}
