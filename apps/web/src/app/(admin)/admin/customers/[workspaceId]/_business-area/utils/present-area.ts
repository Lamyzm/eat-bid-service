/**
 * @module 책임: 운영 고객 화면 `넣을 지역` 판의 말(출처·지역 이름·고르개 찾기)을 만든다(#482). 코드 체계는 eaT 참가제한지역 하나이고,
 * 이름은 관측 라벨, 없으면 코드 글자로 부른다 — 라벨이 없는 코드도 고를 수 있어야 그 코드로 제한된 공고를 받을 수 있다.
 */
import type { OperatorBusinessArea } from '@/api/operator';
import type { EligibilityArea, EligibilityAreaGroup } from '@/api/eligibility-areas';

import type { Tone } from '@/shared/ui/tone-tag';

export function areaName(area: EligibilityArea): string {
  return area.label ?? area.code;
}

/** 시군구 code value id → 시도 이름(`경상남도`)이다. 시도 줄(`경상남도 전체`)은 제 이름에 시도가 있어 넣지 않는다. */
export type SidoIndex = ReadonlyMap<string, string>;

/** 고객 한 명의 사업장 지역을 읽는 상태다. */
export type BusinessAreasState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'ready';
      /** 등록한 사업장 번호로 찾는다. 지역을 읽은 뒤 등록한 사업장은 없다. */
      readonly areas: ReadonlyMap<string, OperatorBusinessArea>;
      readonly index: SidoIndex;
      readonly retry: () => void;
    };

/**
 * 시도 묶음 머리의 이름(`경남/전체`, `경상남도 전체`)에서 시도를 뗀다. 묶음 머리에 라벨이 없으면 시도를 붙이지 않는다(코드 글자를 시도로
 * 쓰지 않는다).
 */
export function sidoIndex(groups: readonly EligibilityAreaGroup[]): SidoIndex {
  const index = new Map<string, string>();
  for (const group of groups) {
    const sido = group.all.label?.replace(/\s*\/?\s*전체$/u, '').trim();
    if (sido === undefined || sido === '') continue;
    for (const part of group.parts) index.set(part.codeValueId, sido);
  }
  return index;
}

/**
 * 고른 지역과 줄 요약에서 부르는 이름이다. 시군구 이름은 시도마다 겹친다(`중구`·`고성군`) — 목록 밖에서는 묶음 머리가 없으므로 시도를
 * 붙여야 잘못 고른 것을 알아챈다.
 */
export function qualifiedAreaName(area: EligibilityArea, index: SidoIndex): string {
  const name = areaName(area);
  const sido = index.get(area.codeValueId);
  // eaT 라벨은 대개 `경남/김해시`처럼 시도를 이미 달고 온다. 그때는 두 번 붙이지 않는다.
  return sido === undefined || name.startsWith(sido) ? name : `${sido} ${name}`;
}

/** code value id로 지역 이름을 찾는 함수다. 목록에 없으면 null이다. */
export function areaNameLookup(
  groups: readonly EligibilityAreaGroup[]
): (codeValueId: string) => string | null {
  const index = sidoIndex(groups);
  const names = new Map(
    groups
      .flatMap((group) => [group.all, ...group.parts])
      .map((area) => [area.codeValueId, qualifiedAreaName(area, index)])
  );
  return (codeValueId) => names.get(codeValueId) ?? null;
}

/** 출처 칩이다. 지역 모름만 할 일이라 호박색, 운영자가 정한 지역은 사람이 바꿀 수 있는 값이라 파랑, 지난 투찰은 사실이라 회색이다. */
export function sourceTag(source: OperatorBusinessArea['source']): { text: string; tone: Tone } {
  switch (source) {
    case 'past-bids':
      return { text: '최근 12개월 투찰', tone: 'neutral' };
    case 'operator':
      return { text: '운영자가 정함', tone: 'brand' };
    case 'unset':
      return { text: '정하지 않음', tone: 'caution' };
  }
}

/** 지난 투찰 지역은 수십 개일 수 있다. 줄에는 앞 셋을 보이고 남은 지역은 펼쳐 본다. 지역이 없으면 둘 다 비어 있다. */
export function areaSummary(
  areas: readonly EligibilityArea[],
  index: SidoIndex,
  shown = 3
): { readonly head: readonly string[]; readonly rest: readonly string[] } {
  const names = areas.map((area) => qualifiedAreaName(area, index));
  return { head: names.slice(0, shown), rest: names.slice(shown) };
}

/** 지역 이름을 가운뎃점으로 잇는다. 줄이 바뀌어도 시도와 시군구가 떨어지지 않게 이름 안의 빈칸은 끊기지 않는 빈칸으로 둔다. */
export function areaLine(names: readonly string[]): string {
  return names.map((name) => name.replaceAll(' ', '\u00a0')).join(' · ');
}

/**
 * 찾기 글로 시도 묶음을 거른다. 시도 이름이 맞으면 그 묶음을 통째로 보이고, 아니면 이름이 맞는 시군구만 남긴다. 공백만 다른 글은 같은
 * 찾기다.
 */
export function filterGroups(
  groups: readonly EligibilityAreaGroup[],
  query: string
): readonly EligibilityAreaGroup[] {
  const needle = query.replaceAll(/\s/gu, '');
  if (needle === '') return groups;
  const hit = (area: EligibilityArea) => areaName(area).replaceAll(/\s/gu, '').includes(needle);
  return groups.flatMap((group) => {
    if (hit(group.all)) return [group];
    const parts = group.parts.filter(hit);
    return parts.length === 0 ? [] : [{ ...group, parts }];
  });
}

/** 지역 하나를 켜거나 끈 새 목록이다. 다시 켠 지역은 끝에 붙는다 — 고른 칩 줄이 누른 순서대로 쌓인다. */
export function toggleArea(
  picked: readonly EligibilityArea[],
  area: EligibilityArea,
  checked: boolean
): readonly EligibilityArea[] {
  const rest = picked.filter((item) => item.codeValueId !== area.codeValueId);
  return checked ? [...rest, area] : rest;
}

/** 고른 지역이 지금 정한 지역과 같은 묶음인지 본다. 같으면 저장하지 않는다 — 같은 지역을 다시 저장하면 정한 시각만 바뀐다. */
export function sameAreas(
  picked: readonly EligibilityArea[],
  current: readonly EligibilityArea[]
): boolean {
  const ids = new Set(picked.map((area) => area.codeValueId));
  return ids.size === current.length && current.every((area) => ids.has(area.codeValueId));
}
