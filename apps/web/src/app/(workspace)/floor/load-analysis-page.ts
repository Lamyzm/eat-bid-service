/**
 * @module 책임: 심화 분석의 세 조회(등록 사업장·참가제한지역 목록·지역 분석)를 주입받아 실행하고, 사업장 없음·연결된 사업장 없음·넣은
 * 공고 없음·조회 실패·분석(머리 넷·그래프·업체 표·분포와 고르개)을 화면 상태 하나로 모은다.
 *
 * 조회 함수를 주입받는 이유는 RSC의 서버 요청과 시험이 같은 조립을 지나게 하려는 것이다. 창은 성적과 같이 진행 중인 달을 뺀 앞 달들이다.
 */
import { Temporal } from '@eatbid/domain';
import type {
  EligibilityArea,
  EligibilityAreaGroup
} from '@eatbid/contracts/api/v1/eligibility-areas';

import type { BusinessAreaAnalysisRead, MyBusinessesRead } from '@/api/account/server';
import type { EligibilityAreasRead } from '@/api/eligibility-areas/server';
import { closedMonths } from '@/entities/auction-ledger/utils/ledger-score';
import type { RateChartInput } from '@/entities/rate-chart/utils/present-rate-chart';

import { noticesOf, presentHead, type BoardHead } from './_board/utils/present-board';
import { presentFirms, type FirmRow } from './_firms/utils/present-firms';
import { floorSpread, winningSpread, type Spread } from './_spread/utils/present-spread';
import {
  ANALYSIS_MONTHS,
  DEFAULT_ANALYSIS_MONTHS,
  buildAnalysisRoute,
  idOf,
  type AnalysisRoute,
  type AnalysisSearch
} from './_utils/analysis-search';

/** 하한율 묶음이다. eatbid 값과 같은 90% 공고만 본다 — 하한율이 다른 공고를 섞으면 하한선 범위가 두 무리로 갈린다. */
const FLOOR_RATE = '90.000';

export interface PickOption {
  readonly key: string;
  readonly label: string;
  readonly href: AnalysisRoute;
  readonly selected: boolean;
}

export interface AnalysisPickers {
  readonly periods: readonly PickOption[];
  readonly businesses: readonly PickOption[];
  /** 고른 지역과 같은 시도의 지역들이다. 목록을 못 읽었으면 비어 있다. */
  readonly areas: readonly PickOption[];
  readonly sidos: readonly PickOption[];
}

export interface AnalysisBoard {
  readonly kind: 'ready';
  readonly todayText: string;
  /** "2026년 6월~11월" 꼴이다. */
  readonly rangeText: string;
  readonly areaName: string;
  readonly businessName: string;
  readonly pickers: AnalysisPickers;
  readonly head: BoardHead;
  readonly chart: RateChartInput;
  readonly firms: readonly FirmRow[];
  readonly winning: Spread;
  readonly floor: Spread;
}

export type AnalysisView =
  | AnalysisBoard
  | { readonly kind: 'no-area'; readonly businessName: string; readonly pickers: AnalysisPickers }
  | { readonly kind: 'no-business' }
  | { readonly kind: 'unlinked' }
  | { readonly kind: 'failed' };

interface Dependencies {
  readonly search: AnalysisSearch;
  /** 오늘 KST 날짜(`2026-12-07`)다. */
  readonly today: string;
  readonly readBusinesses: () => Promise<MyBusinessesRead>;
  readonly readAreas: () => Promise<EligibilityAreasRead>;
  readonly readAnalysis: (input: {
    readonly businessId: string;
    readonly fromMonth: string;
    readonly throughMonth: string;
    readonly floorRate: string;
    readonly eligibilityAreaId: string | null;
  }) => Promise<BusinessAreaAnalysisRead>;
}

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;

function todayText(today: Temporal.PlainDate): string {
  return `오늘 ${today.year}년 ${today.month}월 ${today.day}일 ${WEEKDAYS[today.dayOfWeek - 1]}요일`;
}

function rangeText(months: readonly Temporal.PlainYearMonth[]): string {
  const first = months[0]!;
  const last = months[months.length - 1]!;
  const tail = first.year === last.year ? `${last.month}월` : `${last.year}년 ${last.month}월`;
  return `${first.year}년 ${first.month}월~${tail}`;
}

/** 라벨은 `경남/김해시` 꼴이다. 칩에는 뒤쪽 이름만 쓴다. 라벨이 관측되지 않은 코드는 코드 문자열로 부른다. */
function areaLabel(area: EligibilityArea, part: 'whole' | 'tail' | 'head'): string {
  if (area.label === null) return area.code;
  const [head, tail] = area.label.split('/');
  if (part === 'head') return head ?? area.label;
  if (part === 'tail') return tail ?? area.label;
  return area.label;
}

/** 이 체계에서 시도 묶음은 코드 앞 두 자리가 같다(`15000 경남/전체`, `15653 경남/김해시`). 서버 목록이 같은 규칙으로 묶어 준다. */
/** 판 제목의 짧은 이름이다(`김해시`). 시도 전체 코드는 `경남/전체`를 그대로 쓴다 — `전체`만으로는 어디인지 모른다. */
function shortName(area: EligibilityArea): string {
  const tail = areaLabel(area, 'tail');
  return tail === '전체' ? areaLabel(area, 'whole') : tail;
}

function groupOf(
  groups: readonly EligibilityAreaGroup[],
  code: string
): EligibilityAreaGroup | null {
  return groups.find((group) => group.all.code.slice(0, 2) === code.slice(0, 2)) ?? null;
}

function linkedBusinesses(read: Extract<MyBusinessesRead, { kind: 'businesses' }>) {
  return read.response.businesses.flatMap((business, index) =>
    business.supplier.kind === 'linked'
      ? [
          {
            businessId: business.businessId,
            name: business.supplierLabel ?? `${index + 1}번 사업장`
          }
        ]
      : []
  );
}

export async function loadAnalysisPage(dependencies: Dependencies): Promise<AnalysisView> {
  try {
    const today = Temporal.PlainDate.from(dependencies.today);
    const listed = await dependencies.readBusinesses();
    if (listed.kind !== 'businesses') return { kind: 'failed' };
    if (listed.response.businesses.length === 0) return { kind: 'no-business' };
    const businesses = linkedBusinesses(listed);
    const chosen =
      businesses.find((business) => business.businessId === idOf(dependencies.search.business)) ??
      businesses[0];
    if (chosen === undefined) return { kind: 'unlinked' };
    const monthCount = dependencies.search.months ?? DEFAULT_ANALYSIS_MONTHS;
    const months = closedMonths(today.toPlainYearMonth(), monthCount);
    const window = {
      fromMonth: months[0]!.toString(),
      throughMonth: months[months.length - 1]!.toString()
    };
    const requested = idOf(dependencies.search.area);
    const ask = (eligibilityAreaId: string | null) =>
      dependencies.readAnalysis({
        businessId: chosen.businessId,
        ...window,
        floorRate: FLOOR_RATE,
        eligibilityAreaId
      });
    const [first, areas] = await Promise.all([ask(requested), dependencies.readAreas()]);
    // 주소에 남은 지역이 참가제한지역이 아니면 기본 지역으로 다시 읽는다.
    const read = first.kind === 'not-found' && requested !== null ? await ask(null) : first;
    if (read.kind !== 'analysis') return { kind: 'failed' };
    const response = read.response;
    const areaId = response.area?.chosenBy === 'request' ? response.area.value.codeValueId : null;
    const businessKey = chosen.businessId === businesses[0]!.businessId ? null : chosen.businessId;
    const route = (change: {
      months?: (typeof ANALYSIS_MONTHS)[number];
      business?: string | null;
      area?: string | null;
    }) =>
      buildAnalysisRoute({
        months: change.months ?? monthCount,
        business: change.business === undefined ? businessKey : change.business,
        area: change.area === undefined ? areaId : change.area
      });
    const group =
      response.area === null || areas.kind !== 'areas'
        ? null
        : groupOf(areas.response.groups, response.area.value.code);
    const currentArea = response.area?.value.codeValueId ?? null;
    const pickers: AnalysisPickers = {
      periods: ANALYSIS_MONTHS.map((option) => ({
        key: String(option),
        label: `${option}달`,
        href: route({ months: option }),
        selected: option === monthCount
      })),
      businesses: businesses.map((business, index) => ({
        key: business.businessId,
        label: business.name,
        href: route({ business: index === 0 ? null : business.businessId }),
        selected: business.businessId === chosen.businessId
      })),
      areas:
        group === null
          ? []
          : [group.all, ...group.parts].map((area) => ({
              key: area.codeValueId,
              label: areaLabel(area, 'tail'),
              href: route({ area: area.codeValueId }),
              selected: area.codeValueId === currentArea
            })),
      sidos:
        areas.kind !== 'areas'
          ? []
          : areas.response.groups.map((candidate) => ({
              key: candidate.all.codeValueId,
              label: areaLabel(candidate.all, 'head'),
              href: route({ area: candidate.all.codeValueId }),
              selected: candidate === group
            }))
    };
    if (response.area === null) return { kind: 'no-area', businessName: chosen.name, pickers };
    const { notices } = noticesOf(response.rows);
    const failed = response.rows.filter(
      (row) => row.floor !== null && row.outcome.state === 'failed'
    ).length;
    return {
      kind: 'ready',
      todayText: todayText(today),
      rangeText: rangeText(months),
      areaName: shortName(response.area.value),
      businessName: chosen.name,
      pickers,
      head: presentHead({ months, notices, failed }),
      chart: {
        form: 'month-averages',
        months,
        notices,
        recordStart: null,
        noticeRowLabel: '지역 공고'
      },
      firms: presentFirms(response.firms, chosen.name),
      winning: winningSpread(notices),
      floor: floorSpread(notices)
    };
  } catch {
    return { kind: 'failed' };
  }
}
