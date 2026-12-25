/**
 * @module 책임: 결과 `내 지역 최근 30일 낙찰` 응답을 화면 상태(목록·지역 미정·옛 코드 지역)와 표시 모델 — 답 숫자·내 지역 줄·기간 줄·개찰일
 * 묶음·줄(학교·공고번호·참가제한지역·낙찰 업체·참여·낙찰 값) — 로 옮긴다.
 *
 * 답 숫자는 서버의 목록 총수(`total`) 그대로다 — 펼친 쪽의 줄 수가 아니다. 심화 분석의 mart 지역 숫자와 섞지 않는다(ADR 0106 결정 5).
 */
import type { MyAreaAwardRowWire, MyAreaAwardsV1Response } from '@eatbid/contracts/api/v1/me';

import type { LiveGroup } from '@/capabilities/live-intake';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

import { dayTitle, kstDay, kstTime } from '@/app/(workspace)/results/_utils/present-kst';

export interface AwardRowView {
  readonly key: string;
  readonly auctionId: string;
  readonly organizationId: string;
  readonly time: string;
  readonly school: string;
  readonly bidNo: string | null;
  readonly areas: string;
  readonly winner: string;
  readonly participants: string;
  readonly awarded: string;
}

export interface AwardGroupView extends LiveGroup<AwardRowView> {
  readonly head: { readonly title: string; readonly count: string };
}

export type AwardsView =
  | { readonly kind: 'area-unset' }
  | { readonly kind: 'legacy-area'; readonly areas: string; readonly period: string }
  | {
      readonly kind: 'ready';
      readonly total: string;
      readonly areas: string;
      readonly period: string;
    };

function areaName(area: { readonly label: string | null; readonly code: string }): string {
  return area.label ?? `지역 코드 ${area.code}`;
}

export function presentAwards(response: MyAreaAwardsV1Response): AwardsView {
  if (
    response.businesses.length > 0 &&
    response.businesses.every((entry) => entry.areaSource === 'unset')
  )
    return { kind: 'area-unset' };
  const inUse = response.areas.filter((entry) => entry.inUse);
  const { fromDate, throughDate } = response.period;
  const period = `개찰일 기준 지난 30일 · ${fromDate.slice(5)} ~ ${throughDate.slice(5)}`;
  // 고른 사업장의 지역이 모두 eaT가 지금 쓰지 않는 옛 코드면 줄이 들어올 수 없다. 0건을 "공고 없음"으로 읽히지 않게 따로 말한다.
  if (response.areas.length > 0 && inUse.length === 0)
    return {
      kind: 'legacy-area',
      areas: response.areas.map((entry) => areaName(entry.area)).join('·'),
      period
    };
  return {
    kind: 'ready',
    total: String(response.total),
    areas: inUse.map((entry) => areaName(entry.area)).join(', '),
    period
  };
}

function rowOf(row: MyAreaAwardRowWire): AwardRowView {
  const [first, ...rest] = row.eligibilityAreas;
  return {
    key: row.auctionId,
    auctionId: row.auctionId,
    organizationId: row.organization.organizationId,
    time: kstTime(row.openedAt),
    school: row.organization.label ?? '학교 이름 모름',
    bidNo: row.displayBidNo,
    areas:
      first === undefined
        ? '–'
        : rest.length === 0
          ? areaName(first)
          : `${areaName(first)} 외 ${rest.length}`,
    // 하한 위 최저를 둘 이상이 같은 값으로 내 누가 땄는지 가릴 수 없으면 서버가 null을 준다. 이름을 짓지 않는다.
    winner: row.winner?.name ?? '업체 모름',
    participants: formatCount(row.participantCount, '곳'),
    awarded: row.awardedRate === null ? '–' : formatValuePercent(row.awardedRate.value)
  };
}

export function presentAwardGroups(
  rows: readonly MyAreaAwardRowWire[],
  throughDate: string
): readonly AwardGroupView[] {
  const byDay = new Map<string, MyAreaAwardRowWire[]>();
  for (const row of rows) {
    const day = kstDay(row.openedAt);
    byDay.set(day, [...(byDay.get(day) ?? []), row]);
  }
  return [...byDay].map(([day, dayRows]) => {
    return {
      key: day,
      hasHead: true,
      rows: dayRows.map(rowOf),
      head: {
        title: dayTitle(day, throughDate),
        count: formatCount(dayRows.length)
      }
    };
  });
}
