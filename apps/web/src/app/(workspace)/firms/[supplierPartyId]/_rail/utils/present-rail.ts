/**
 * @module 책임: 업체 상세 오른쪽 열(자주 넣은 학교·이 업체가 넣은 공고를 가져간 업체) 표시 모델을 머리·요약 응답에서 만든다(#1005, #1118).
 * 학교 마지막 날과 가져간 업체 낙찰 값은 서버가 같은 범위 전체에서 센 값(`include=top-details`)이다 — 넣은 공고 줄은 1000줄에서 잘려
 * 거기서 세면 넣은 공고가 많은 업체일수록 칸이 빈다.
 */
import type { FirmProfileReadyWire } from '@eatbid/contracts/api/v1/firms';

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

type TopWinner = FirmProfileReadyWire['topWinners'][number];

/** 자주 넣은 학교다. `마지막`은 같은 범위에서 그 학교 공고에 넣은 마지막 개찰일이다. 서버가 싣지 않았으면 날을 쓰지 않는다. */
export function presentSchools(profile: FirmProfileReadyWire): SchoolLineView[] {
  const today = todayOf(profile);
  return profile.topOrganizations.map((entry) => {
    const id = entry.organization.organizationId;
    return {
      key: id,
      organizationId: id,
      name: entry.organization.name ?? '이름 모를 학교',
      href: buildSchoolRoute({ organizationId: id }),
      detail: [
        `넣은 공고 ${formatCount(entry.auctionCount)}`,
        `낙찰 ${formatCount(entry.wonCount)}`,
        ...(entry.lastOpenedAt === undefined
          ? []
          : [`마지막 ${dateText(entry.lastOpenedAt, today)}`])
      ].join(' · ')
    };
  });
}

/**
 * 가져간 업체의 낙찰 값 한 줄이다. 낙찰 값을 아는 공고가 5건부터는 서버의 아래쪽 가운데(실제 공고 하나의 값, 요약과 같은 정의), 아래면 늦은
 * 값을 셋까지 늘어놓는다 — 표본이 적으면 가운데가 뜻을 잃는다. 값을 아는 공고가 없으면 null이다.
 */
function winnerValueText(row: TopWinner): string | null {
  const rate = row.awardedBidRate;
  if (rate === undefined || rate.sampleCount === 0) return null;
  if (rate.sampleCount < LIST_AWARDED_BELOW)
    return rate.latest.length === 0
      ? null
      : `낙찰 값 ${rate.latest.map((value) => formatValuePercent(value.value)).join(' · ')}`;
  return rate.median === null ? null : `낙찰 값 가운데 ${formatValuePercent(rate.median.value)}`;
}

/** 이 업체가 넣은 공고를 가져간 업체다. 내 사업장은 빼지 않고 그 이름과 표지로 둔다(#938 인수 기준). */
export function presentWinners(profile: FirmProfileReadyWire, mine: MyFirms): WinnerLineView[] {
  return profile.topWinners.map((row) => {
    const own = mine.get(row.supplierPartyId);
    return {
      key: row.supplierPartyId,
      name: own ?? row.name ?? '이름 모름',
      href: own === undefined ? buildFirmRoute({ supplierPartyId: row.supplierPartyId }) : null,
      mine: own !== undefined,
      countText: `낙찰 ${formatCount(row.auctionCount)}`,
      valueText: winnerValueText(row)
    };
  });
}
