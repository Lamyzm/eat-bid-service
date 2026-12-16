/**
 * @module 책임: 지난 공고 그림의 전국 낙찰 옅은 점 거름(지역·품목)을 주소 값에서 계약 query로 옮기고, 거름 판의 줄·단추 글과 건수 글을 낸다.
 * 시도는 참가제한지역과 다른 체계라 서버가 잇지 않으므로(AGENTS 6) 여기서 전국 지역 목록으로 그 시도의 지역 id들을 펼친다.
 */
import type {
  AwardItemKey,
  NationalAreasV1Response,
  NationalAwardPointsV1Response
} from '@eatbid/contracts/api/v1/analysis';
import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import { splitAreaLabel } from '@/entities/area-figure/utils/area-figure';
import { formatCount } from '@/shared/lib/number-format';

import {
  NATIONAL_ITEM_TOKENS,
  type NationalItemToken
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-search';

/** 품목 제한 없는 공고 칸의 이름이다. 라벨 없는 공고는 품목을 모르는 것이 아니라 원문이 품목 제한을 두지 않은 공고다(#496). */
const UNRESTRICTED_LABEL = '품목 제한 없음';

export function itemTokenOf(key: AwardItemKey): NationalItemToken {
  return key.kind === 'atom' ? key.atom : 'unrestricted';
}

export function itemLabel(token: NationalItemToken): string {
  return token === 'unrestricted' ? UNRESTRICTED_LABEL : token;
}

/** 고른 품목을 판의 순서(원자 여덟 → 제한 없음)로 겹침 없이 늘어놓는다. 주소 순서와 상관없이 선·글 순서가 같게. */
export function orderedItems(tokens: readonly NationalItemToken[]): readonly NationalItemToken[] {
  return NATIONAL_ITEM_TOKENS.filter((token) => tokens.includes(token));
}

/** 품목 거름의 계약 꼴이다. 제한 없음만 고르면 `only`, 원자와 함께면 `include`다(계약은 `only`와 원자를 함께 받지 않는다). */
export function itemQueryOf(tokens: readonly NationalItemToken[]): {
  readonly items: readonly AuctionItemAtom[];
  readonly itemUnrestricted: 'include' | 'only' | null;
} {
  const items = orderedItems(tokens).filter(
    (token): token is AuctionItemAtom => token !== 'unrestricted'
  );
  const unrestricted = tokens.includes('unrestricted');
  return {
    items,
    itemUnrestricted: !unrestricted ? null : items.length === 0 ? 'only' : 'include'
  };
}

export type RegionChoice =
  | { readonly kind: 'all' }
  | { readonly kind: 'sido'; readonly id: string }
  | { readonly kind: 'area'; readonly id: string };

const REGION_TOKEN = /^([sa])([1-9][0-9]*)$/;

/** 주소의 지역 값(`s<시도 id>`·`a<지역 id>`)을 읽는다. 꼴이 틀리면 전국이다. */
export function parseRegion(token: string | null): RegionChoice {
  const match = token === null ? null : REGION_TOKEN.exec(token);
  if (match === null) return { kind: 'all' };
  const id = match[2] ?? '';
  return match[1] === 's' ? { kind: 'sido', id } : { kind: 'area', id };
}

export function regionToken(choice: RegionChoice): string | null {
  if (choice.kind === 'all') return null;
  return `${choice.kind === 'sido' ? 's' : 'a'}${choice.id}`;
}

/**
 * 계약에 실을 참가제한지역 id들이다. 전국은 빈 목록, 지역 하나는 그 id, 시도는 그 시도의 시도 전체 제한 코드와 시군구 코드 전부다.
 * 시도를 펼칠 목록이 아직 없으면 null이라 부르는 쪽이 읽기를 미룬다 — 전국으로 먼저 읽고 다시 읽으면 점이 한 번 엉뚱하게 깔린다.
 * 목록에 없는 시도(낡은 주소)는 전국으로 읽는다.
 */
export function regionAreaIds(
  choice: RegionChoice,
  areas: NationalAreasV1Response | null
): readonly string[] | null {
  if (choice.kind === 'all') return [];
  if (choice.kind === 'area') return [choice.id];
  if (areas === null) return null;
  const sido = areas.sidos.find((row) => row.sido.codeValueId === choice.id);
  if (sido === undefined) return [];
  return [
    ...(sido.whole === null ? [] : [sido.whole.area.codeValueId]),
    ...sido.areas.map((row) => row.area.codeValueId)
  ];
}

export interface RegionGroup {
  readonly name: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
}

function sidoName(sido: NationalAreasV1Response['sidos'][number]): string {
  return splitAreaLabel(sido.sido.label, sido.sido.code).sido ?? sido.sido.label ?? sido.sido.code;
}

/** 지역 고르기 목록이다. 시도마다 묶음 하나이고 첫 줄이 그 시도 전체, 다음 줄이 시군구다. 이름 순으로 둔다. */
export function regionGroups(areas: NationalAreasV1Response): readonly RegionGroup[] {
  return areas.sidos
    .map((sido) => {
      const name = sidoName(sido);
      return {
        name,
        options: [
          { value: `s${sido.sido.codeValueId}`, label: `${name} 전체` },
          ...sido.areas
            .map((row) => ({
              value: `a${row.area.codeValueId}`,
              label: splitAreaLabel(row.area.label, row.area.code).local ?? `${name} 전체`
            }))
            .toSorted((a, b) => a.label.localeCompare(b.label, 'ko'))
        ]
      };
    })
    .toSorted((a, b) => a.name.localeCompare(b.name, 'ko'));
}

/** 고른 지역의 짧은 이름이다(`전국`·`경남`·`김해시`). 목록이 아직 없으면 전국이 아닌 한 `지역`이다. */
export function regionLabel(choice: RegionChoice, areas: NationalAreasV1Response | null): string {
  if (choice.kind === 'all') return '전국';
  const value = regionToken(choice);
  const groups = areas === null ? [] : regionGroups(areas);
  for (const group of groups) {
    const option = group.options.find((row) => row.value === value);
    if (option !== undefined) return choice.kind === 'sido' ? group.name : option.label;
  }
  return '지역';
}

/** 띠 조건 단추 글(`전국 낙찰 · 경남 · 육류 외 1`)이다. 묶음 이름을 앞에 두어 학교 조건 단추와 가른다. */
export function filterChipText(region: string, tokens: readonly NationalItemToken[]): string {
  const ordered = orderedItems(tokens);
  const first = ordered[0];
  const items =
    first === undefined
      ? '모든 품목'
      : ordered.length === 1
        ? itemLabel(first)
        : `${itemLabel(first)} 외 ${ordered.length - 1}`;
  return `전국 낙찰 · ${region} · ${items}`;
}

/** 전국 낙찰 건수 글이다. 점이 상한을 넘어 고르게 뽑혔으면 몇 건 중 몇 건을 그렸는지 말한다. */
export function sampleText(sampleCount: number, shown: number): string {
  return shown < sampleCount
    ? `${formatCount(sampleCount)} 중 ${formatCount(shown)} 표시`
    : formatCount(sampleCount);
}

/** 품목 칸 한 줄이다(`ConditionRowView`와 같은 꼴). */
export interface ItemRow {
  readonly value: NationalItemToken;
  readonly label: string;
  readonly count: number;
  readonly resultCount?: number;
  readonly checked: boolean;
}

/**
 * 품목 칸 줄들이다. 숫자는 품목 거름만 뺀 조건(기간·지역)에서 그 칸에 걸리는 공고 수(`facets.items`)다. 묶음 안 여럿은 "또는"이라 다른 칸을 이미
 * 골랐으면 0건 칸을 더 골라도 점이 0이 되지 않으므로 막지 않는다 — 누르면 0건이 되는 칸만 막는 규칙(`condition-row`)을 따른다.
 */
export function itemRows(
  facets: NationalAwardPointsV1Response['facets']['items'],
  selected: readonly NationalItemToken[]
): readonly ItemRow[] {
  const counts = new Map(facets.map((facet) => [itemTokenOf(facet.item), facet.count]));
  return NATIONAL_ITEM_TOKENS.map((token) => {
    const count = counts.get(token) ?? 0;
    const checked = selected.includes(token);
    const keepsPoints = checked || selected.length > 0;
    return {
      value: token,
      label: itemLabel(token),
      count,
      ...(count === 0 && keepsPoints ? { resultCount: 1 } : {}),
      checked
    };
  });
}

/** 한 그림에 그리는 품목 선의 수다. 회색 명도·점선 꼴로 가를 수 있는 것이 셋이라(`PLOT_SERIES_LINES`) 넷째부터는 선을 그리지 않는다. */
export const MAX_TREND_LINES = 3;

export interface TrendLine {
  readonly token: NationalItemToken;
  readonly label: string;
  readonly count: number;
  /** 달마다 `{ 달 이름, 가운데(%p 글), 건수 }`다. 달 순이다. */
  readonly months: readonly {
    readonly month: string;
    readonly medianPp: string;
    readonly count: number;
  }[];
}

/**
 * 고른 품목의 달별 가운데 선이다. 앞 셋만 그리고 몇 개를 그리지 않았는지 함께 낸다. 품목을 고르지 않았거나 달별 값이 없으면 선이 없다.
 * 가운데는 서버가 센 값 그대로다(§9.5) — 건수가 적은 달을 빼거나 메우지 않고, 그 달의 건수만 함께 넘겨 그리는 쪽이 옅게 그린다.
 */
export function trendLines(
  response: Pick<NationalAwardPointsV1Response, 'monthly' | 'facets'> | null,
  tokens: readonly NationalItemToken[]
): { readonly lines: readonly TrendLine[]; readonly omitted: number } {
  const ordered = orderedItems(tokens);
  if (response === null || response.monthly === null || ordered.length === 0)
    return { lines: [], omitted: 0 };
  const monthly = response.monthly;
  const counts = new Map(
    response.facets.items.map((facet) => [itemTokenOf(facet.item), facet.count])
  );
  const lines = ordered.slice(0, MAX_TREND_LINES).map((token) => ({
    token,
    label: itemLabel(token),
    count: counts.get(token) ?? 0,
    months: monthly
      .filter((row) => itemTokenOf(row.item) === token)
      .map((row) => ({
        month: row.month,
        medianPp: row.medianAboveFloorPp.value,
        count: row.count
      }))
      .toSorted((a, b) => a.month.localeCompare(b.month))
  }));
  return { lines, omitted: Math.max(0, ordered.length - MAX_TREND_LINES) };
}
