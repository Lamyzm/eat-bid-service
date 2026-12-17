/**
 * @module 책임: 업체 상세 응답(`getFirmProfile`)과 이 계정의 사업장 목록을 머리·보는 범위 칩·요약·달 막대·품목·오른쪽 열(자주 넣은 학교·가져간 업체)
 * 표시 모델로 바꾼다(#1005). 숫자 꼴은 `number-format`이, 날짜 꼴은 상태 사전이 소유한다.
 */
import type { FirmBidRowWire, FirmProfileReadyWire } from '@eatbid/contracts/api/v1/firms';
import { Temporal } from '@eatbid/domain';
import { dayText, timeText } from '@eatbid/state-words';

import { buildAnalysisRoute } from '@/routing/analysis';
import { buildFirmRoute } from '@/routing/firm';
import { buildSchoolRoute } from '@/routing/school';
import { formatCount, formatValuePercent, groupDigits } from '@/shared/lib/number-format';
import type { FactItem } from '@/shared/ui/fact-list';

import type {
  FirmHeadingView,
  FirmItemsView,
  FirmMonthsView,
  FirmScopeView,
  FirmSummaryView,
  SchoolLineView,
  WinnerLineView
} from './firm-view';

const KST = 'Asia/Seoul';

/** 이 계정 사업장의 원본 업체 id → 화면 이름(`supplierLabel` 또는 `사업장 N`)이다. */
export type MyFirms = ReadonlyMap<string, string>;

/** 낙찰 값을 하나씩 늘어놓는 문턱이다. 이보다 적으면 가운데값이 뜻을 잃어 값을 그대로 보인다(05-fixes 낙찰 값 규칙). */
export const LIST_AWARDED_BELOW = 5;

function todayOf(profile: FirmProfileReadyWire): Temporal.PlainDate {
  return Temporal.Instant.from(profile.meta.asOf).toZonedDateTimeISO(KST).toPlainDate();
}

function dateText(at: string, today: Temporal.PlainDate): string {
  return dayText(Temporal.Instant.from(at).toZonedDateTimeISO(KST).toPlainDate(), today);
}

/** eaT 지역 라벨 `경남/양산시`를 화면 글 `경남 양산시`로 쓴다. */
function areaText(label: string | null, code: string): string {
  return label === null ? code : label.replaceAll('/', ' ');
}

export function presentHeading(profile: FirmProfileReadyWire, mine: MyFirms): FirmHeadingView {
  const today = todayOf(profile);
  const { firm } = profile;
  const facts: FactItem[] = [];
  if (firm.lastBidAt !== null)
    facts.push({ term: '마지막 투찰', detail: dateText(firm.lastBidAt, today) });
  if (firm.previousNames.length > 0)
    facts.push({
      term: '이전 이름',
      detail: firm.previousNames.map((entry) => entry.name).join(', ')
    });
  return {
    name: firm.name ?? '이름 모름',
    mine: mine.get(firm.supplierPartyId) ?? null,
    mainArea:
      firm.mainArea === null
        ? null
        : {
            text: areaText(firm.mainArea.label, firm.mainArea.code),
            href: buildAnalysisRoute({
              areaId: firm.mainArea.codeValueId,
              period: '12m',
              businessId: null
            })
          },
    facts
  };
}

function bundleLabel(bundle: FirmProfileReadyWire['bundles'][number]): string {
  const method = bundle.awardMethod?.label ?? '낙찰 방식 모름';
  const floor =
    bundle.floorRate === null
      ? '하한율 모름'
      : `낙찰하한율 ${formatValuePercent(bundle.floorRate.value)}`;
  return `${method} ${floor}`;
}

/**
 * 기간 두 칩과 묶음 칩이다. 칩은 주소를 바꾸는 링크라 서버가 그 범위로 다시 읽는다. 묶음 칩은 이 업체가 넣은 공고 많은 순이고 맨 뒤에 `모든
 * 묶음`이다 — 고른 묶음은 응답 `scope`와 견준다. 두 축 가운데 하나라도 모르는 묶음은 주소로 고를 수 없어(계약이 모름을 거르지 않는다) 뺀다.
 */
export function presentScope(profile: FirmProfileReadyWire): FirmScopeView {
  const id = profile.firm.supplierPartyId;
  const { scope } = profile;
  const filtered = scope.awardMethod !== null || scope.floorRate !== null;
  const axes = filtered
    ? {
        awardMethod: scope.awardMethod?.codeValueId ?? null,
        floorRate: scope.floorRate?.value ?? null
      }
    : { bundle: 'all' as const };
  const total = profile.bundles.reduce((sum, bundle) => sum + bundle.auctionCount, 0);
  return {
    periods: (['12m', '24m'] as const).map((period) => ({
      key: period,
      label: period === '12m' ? '지난 1년' : '지난 2년',
      href: buildFirmRoute({ supplierPartyId: id, period, ...axes }),
      current: scope.period === period
    })),
    bundles: [
      ...profile.bundles
        .filter((bundle) => bundle.awardMethod !== null && bundle.floorRate !== null)
        .map((bundle) => ({
          key: `${bundle.awardMethod?.codeValueId}:${bundle.floorRate?.value}`,
          label: `${bundleLabel(bundle)} ${formatCount(bundle.auctionCount)}`,
          href: buildFirmRoute({
            supplierPartyId: id,
            period: scope.period,
            awardMethod: bundle.awardMethod?.codeValueId ?? null,
            floorRate: bundle.floorRate?.value ?? null
          }),
          current:
            filtered &&
            bundle.awardMethod?.codeValueId === scope.awardMethod?.codeValueId &&
            bundle.floorRate?.value === scope.floorRate?.value
        })),
      {
        key: 'all',
        label: `모든 묶음 ${formatCount(total)}`,
        href: buildFirmRoute({ supplierPartyId: id, period: scope.period, bundle: 'all' }),
        current: !filtered
      }
    ],
    widenedNote: scope.widened ? '지난 1년에 넣은 공고가 없어서 2년 기준으로 보여 드려요.' : null
  };
}

/**
 * 요약 넷이다. 낙찰 값은 낙찰이 5건 아래면 넣은 공고 줄에서 값을 그대로 늘어놓고(가운데값이 뜻을 잃는다), 5건부터는 서버의 가운데값이다.
 * 참여는 가운데값 `보통 참여 N곳`이다(#938 숫자 표기).
 */
export function presentSummary(
  profile: FirmProfileReadyWire,
  awardedRows: readonly FirmBidRowWire[]
): FirmSummaryView {
  const today = todayOf(profile);
  const { summary, meta } = profile;
  const awarded = summary.results.awarded;
  const awardedValues = awardedRows.flatMap((row) =>
    row.result === 'awarded' && row.bidRate !== null ? [formatValuePercent(row.bidRate.value)] : []
  );
  const wonText =
    awarded === 0
      ? '–'
      : awarded < LIST_AWARDED_BELOW
        ? awardedValues.join(', ') || '–'
        : summary.wonBidRate.median === null
          ? '–'
          : `가운데 ${formatValuePercent(summary.wonBidRate.median.value)}`;
  const total = profile.bundles.reduce((sum, bundle) => sum + bundle.auctionCount, 0);
  const basis: FactItem[] = [
    { term: '개찰 기간', detail: `${meta.window.fromMonth} ~ ${meta.window.throughMonth}` },
    { term: '모든 묶음 공고', detail: formatCount(total) }
  ];
  if (meta.lineage.computedAt !== null)
    basis.push({
      term: '기준',
      detail: timeText(
        Temporal.Instant.from(meta.lineage.computedAt).toZonedDateTimeISO(KST),
        today
      )
    });
  return {
    auctionNumber: groupDigits(summary.auctionCount),
    stats: [
      { term: '낙찰', detail: formatCount(awarded) },
      { term: '낙찰 값', detail: wonText },
      { term: '하한미달', detail: formatCount(summary.results.belowFloor) },
      {
        term: '보통 참여',
        detail:
          summary.participants.median === null
            ? '–'
            : formatCount(summary.participants.median, '곳')
      }
    ],
    basis
  };
}

/** 달 막대다. 창의 모든 달(빈 달 0)이 오래된 달부터 온다. 해가 바뀌는 달은 `26년 1월`처럼 해를 붙인다(첫 달은 개찰 기간 줄이 해를 말한다). */
export function presentMonths(profile: FirmProfileReadyWire): FirmMonthsView {
  let year: string | null = null;
  const bars = profile.months.map((month) => {
    const [y = '', m = ''] = month.month.split('-');
    const label = year !== null && y !== year ? `${y.slice(2)}년 ${Number(m)}월` : `${Number(m)}월`;
    year = y;
    return { key: month.month, label, auctionCount: month.auctionCount, wonCount: month.wonCount };
  });
  return {
    bars,
    max: Math.max(0, ...bars.map((bar) => bar.auctionCount)),
    totalText: formatCount(bars.reduce((sum, bar) => sum + bar.auctionCount, 0))
  };
}

/** 품목 비율이다. 품목 코드를 2026-09부터 받아 그 앞 공고는 셈에 없다 — 머리 글이 분모를 말한다. `모름`은 맨 아래다. */
export function presentItems(profile: FirmProfileReadyWire): FirmItemsView {
  const { items } = profile;
  const sorted = items.rows.toSorted(
    (left, right) =>
      Number(left.item === null) - Number(right.item === null) ||
      right.auctionCount - left.auctionCount
  );
  const max = Math.max(1, ...sorted.map((row) => row.auctionCount));
  return {
    note: `${items.observedFromMonth}부터 공고 ${formatCount(items.sampleCount)}`,
    bars: sorted.map((row) => ({
      key: row.item?.codeValueId ?? 'unknown',
      label: row.item?.label ?? '모름',
      countText: formatCount(row.auctionCount),
      percent: Math.round((row.auctionCount / max) * 100),
      unknown: row.item === null
    }))
  };
}

export function presentSchools(profile: FirmProfileReadyWire): SchoolLineView[] {
  return profile.topOrganizations.map((row) => ({
    key: row.organization.organizationId,
    name: row.organization.name ?? '이름 모를 학교',
    href: buildSchoolRoute({ organizationId: row.organization.organizationId }),
    detail: `넣은 공고 ${formatCount(row.auctionCount)}, 낙찰 ${formatCount(row.wonCount)}`
  }));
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
      countText: `낙찰 ${formatCount(row.auctionCount)}`
    };
  });
}
