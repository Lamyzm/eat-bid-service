/**
 * @module 책임: 업체 상세 오른쪽 열(자주 넣은 학교·이 업체가 넣은 공고를 가져간 업체) 표시 모델을 머리·요약 응답과 이미 받은 넣은 공고 줄에서
 * 만든다(#1005, #1110). 마지막 날·낙찰 값 가운데처럼 응답에 없는 칸은 넣은 공고 줄에서 세고, 줄이 잘려 셀 수 없으면 비운다.
 */
import type { FirmBidRowWire, FirmProfileReadyWire } from '@eatbid/contracts/api/v1/firms';

import { buildFirmRoute } from '@/routing/firm';
import { buildSchoolRoute } from '@/routing/school';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

import type {
  SchoolLineView,
  WinnerLineView
} from '@/app/(workspace)/firms/[supplierPartyId]/_utils/firm-view';
import {
  dateText,
  LIST_AWARDED_BELOW,
  todayOf,
  type MyFirms
} from '@/app/(workspace)/firms/[supplierPartyId]/_utils/present-firm';
import { compareRate } from '@/app/(workspace)/firms/[supplierPartyId]/_utils/rate-math';

/**
 * 자주 넣은 학교다. `마지막`은 넣은 공고 줄에서 그 학교의 가장 늦은 개찰일이다. 줄은 늦은 개찰부터 1000줄까지라, 잘렸어도 그 학교 줄이 하나라도
 * 있으면 가장 늦은 날은 맞다. 한 줄도 없으면 날을 쓰지 않는다.
 */
export function presentSchools(
  profile: FirmProfileReadyWire,
  rows: readonly FirmBidRowWire[]
): SchoolLineView[] {
  const today = todayOf(profile);
  const last = new Map<string, string>();
  for (const row of rows)
    if (!last.has(row.organization.organizationId))
      last.set(row.organization.organizationId, row.openedAt);
  return profile.topOrganizations.map((entry) => {
    const id = entry.organization.organizationId;
    const at = last.get(id);
    return {
      key: id,
      organizationId: id,
      name: entry.organization.name ?? '이름 모를 학교',
      href: buildSchoolRoute({ organizationId: id }),
      detail: [
        `넣은 공고 ${formatCount(entry.auctionCount)}`,
        `낙찰 ${formatCount(entry.wonCount)}`,
        ...(at === undefined ? [] : [`마지막 ${dateText(at, today)}`])
      ].join(' · ')
    };
  });
}

/**
 * 가져간 업체의 낙찰 값 한 줄이다. 이 업체가 넣은 공고 가운데 그 업체가 딴 공고의 낙찰 값을 센다. 5건부터는 아래쪽 가운데(실제 공고 하나의 값,
 * 서버 요약과 같은 정의), 아래면 세 개까지 늘어놓는다. 넣은 공고 줄이 잘려 그 업체가 딴 공고를 다 보지 못했으면 null이다 — 일부로 센
 * 가운데를 전체처럼 보이지 않는다.
 */
function winnerValueText(
  supplierPartyId: string,
  taken: number,
  rows: readonly FirmBidRowWire[]
): string | null {
  const values = rows.flatMap((row) =>
    row.winner?.supplierPartyId === supplierPartyId && row.awardedBidRate !== null
      ? [row.awardedBidRate.value]
      : []
  );
  if (values.length === 0 || values.length !== taken) return null;
  if (values.length < LIST_AWARDED_BELOW)
    return `낙찰 값 ${values.slice(0, 3).map(formatValuePercent).join(' · ')}`;
  const sorted = values.toSorted(compareRate);
  const middle = sorted[Math.floor((sorted.length - 1) / 2)];
  return middle === undefined ? null : `낙찰 값 가운데 ${formatValuePercent(middle)}`;
}

/** 이 업체가 넣은 공고를 가져간 업체다. 내 사업장은 빼지 않고 그 이름과 표지로 둔다(#938 인수 기준). */
export function presentWinners(
  profile: FirmProfileReadyWire,
  mine: MyFirms,
  rows: readonly FirmBidRowWire[]
): WinnerLineView[] {
  return profile.topWinners.map((row) => {
    const own = mine.get(row.supplierPartyId);
    return {
      key: row.supplierPartyId,
      name: own ?? row.name ?? '이름 모름',
      href: own === undefined ? buildFirmRoute({ supplierPartyId: row.supplierPartyId }) : null,
      mine: own !== undefined,
      countText: `낙찰 ${formatCount(row.auctionCount)}`,
      valueText: winnerValueText(row.supplierPartyId, row.auctionCount, rows)
    };
  });
}
