/**
 * @module 책임: 참가제한지역 코드를 화면의 지역으로 읽고, 고른 지역에 그 시도의 `전체` 제한을 함께 켠다. `김해시`를 고르면 `경남 전체` 제한 공고에도 넣을 수
 * 있어 함께 보인다. 함께 켠 것은 화면에 보이고 뺄 수 있다(PDR-0042).
 */
import type {
  OpenAuctionFacets,
  OpenAuctionSummaryV1Response
} from '@eatbid/contracts/api/v1/auctions';
import { maxEligibilityAreaSelection } from '@eatbid/contracts/api/v1/eligibility-areas';
import type { NationalAreasV1Response } from '@eatbid/contracts/api/v1/analysis';
import type { MyBidHistorySummaryV1Response } from '@eatbid/contracts/api/v1/me';

type AreaWire = OpenAuctionFacets['eligibilityAreas'][number]['area'];

export interface Area {
  readonly id: string;
  /** 참가제한지역 코드다(`15653` 꼴). 이름을 모르는 지역은 비어 있다. */
  readonly code: string;
  /** 참가제한지역 코드의 앞 두 자리다. 같은 시도의 코드를 묶는다. */
  readonly sidoCode: string;
  readonly sido: string;
  /** 시군구 이름이다. 시도 전체 제한이면 null이다. */
  readonly sigungu: string | null;
}

/** 이 코드 체계는 `앞 두 자리 + 000`이 그 시도 전체다. 서버의 지역 묶음과 같은 규칙이다. */
const WHOLE_SIDO = '000';

/** 라벨은 `경남/창원시`, `경남/전체` 꼴이다. */
export function areaOf({ codeValueId, code, label }: AreaWire): Area {
  const whole = code.endsWith(WHOLE_SIDO);
  const [sido = '', sigungu = ''] = (label ?? '').split('/').map((part) => part.trim());
  // 이름을 관측하지 못한 코드는 시도도 모른다. 코드 글을 그 지역의 이름으로 쓴다.
  const unnamed = `코드 ${code}`;
  return {
    id: codeValueId,
    code,
    sidoCode: code.slice(0, 2),
    sido: sido === '' && whole ? unnamed : sido,
    sigungu: whole ? null : sigungu === '' ? unnamed : sigungu
  };
}

/** `경남 전체`, `경남 창원시`. */
export function areaFullName({ sido, sigungu }: Area): string {
  return `${sido} ${sigungu ?? '전체'}`.trim();
}

/** 좁은 자리의 이름이다: `창원시`, `경남 전체`. */
export function areaShortName(area: Area): string {
  return area.sigungu ?? areaFullName(area);
}

export interface AreaChoice {
  /** 주소에 적힌 고름이다. null은 고른 적이 없음(최근 넣은 지역), 빈 목록은 전국이다. */
  readonly chosen: readonly string[] | null;
  /** 함께 켜진 시도 전체 가운데 사용자가 뺀 것이다. */
  readonly without: readonly string[];
}

export interface AreaBasis {
  /** 최근 1년 동안 넣은 공고의 지역이다. 많이 넣은 차례이고, 넣은 기록이 없으면 비어 있다. */
  readonly recent: readonly Area[];
  /** 마감 전 공고에 적힌 모든 참가제한지역이다. */
  readonly catalog: readonly Area[];
  /** 앞의 둘에 없는 지역의 이름을 찾을 전국 지역이다. 찾을 일이 없어 읽지 않았으면 비어 있다. */
  readonly nationwide: readonly Area[];
}

const knownAreas = ({ nationwide, catalog, recent }: AreaBasis): ReadonlyMap<string, Area> =>
  new Map([...nationwide, ...catalog, ...recent].map((area) => [area.id, area]));

export interface AreaScope {
  readonly kind: 'recent' | 'chosen' | 'nationwide';
  readonly picked: readonly Area[];
  /** 고른 지역 때문에 함께 켜진 시도 전체다. */
  readonly added: readonly Area[];
  /** 조회에 보내는 지역이다. 전국이면 비어 있다. */
  readonly ids: readonly string[];
}

/** 이름도 시도도 모르는 지역을 골랐다. 시도를 모르면 함께 켤 `전체`도 정하지 못한다. */
export const hasUnnamed = ({ picked }: AreaScope): boolean =>
  picked.some(({ sidoCode }) => sidoCode === '');

export function resolveAreas({ chosen, without }: AreaChoice, basis: AreaBasis): AreaScope {
  const { recent, catalog } = basis;
  const known = knownAreas(basis);
  const picked =
    chosen === null
      ? recent
      : // 마감 전 공고가 모두 빠진 지역은 이름을 모를 수 있다. 조건에서 지우면 목록이 말없이 전국으로 넓어지므로 번호를 지킨다.
        chosen.map(
          (id) => known.get(id) ?? { id, code: '', sidoCode: '', sido: '', sigungu: '고른 지역' }
        );
  if (picked.length === 0) return { kind: 'nationwide', picked, added: [], ids: [] };
  const sidos = new Set(picked.map(({ sidoCode }) => sidoCode));
  const added = catalog.filter(
    ({ id, sidoCode, sigungu }) =>
      sigungu === null &&
      sidos.has(sidoCode) &&
      !without.includes(id) &&
      !picked.some((area) => area.id === id)
  );
  return {
    kind: chosen === null ? 'recent' : 'chosen',
    picked,
    added,
    ids: [...new Set([...picked, ...added].map(({ id }) => id))].toSorted()
  };
}

/** 지역 하나를 켜거나 끈 뒤의 고름이다. 처음 고를 때는 지금 보이는 최근 지역에서 시작한다. */
export function toggleArea(
  choice: AreaChoice,
  scope: AreaScope,
  area: Area,
  basis: AreaBasis
): AreaChoice {
  const next = toggled(choice, scope, area);
  // 고른 지역을 모두 뺐으면 전국으로 넓히지 않고 처음(최근 넣은 지역)으로 돌아간다. 처음에 켜져 있는 지역(함께 켜지는
  // 시도 전체 포함)을 뺀 것이면 곧바로 되살아나므로 그때만 전국이다.
  const first = resolveAreas({ chosen: null, without: [] }, basis);
  const back = next.chosen?.length === 0 && !first.ids.includes(area.id);
  // 처음으로 돌아갈 때는 그동안 뺀 시도 전체도 잊는다.
  return back ? { chosen: null, without: [] } : tidy(next, basis);
}

/** 켜진 지역이 없는 시도에서 뺀 `전체`는 지운다. 남겨 두면 그 시도를 다시 고를 때 말없이 빠진다. */
function tidy({ chosen, without }: AreaChoice, basis: AreaBasis): AreaChoice {
  const known = knownAreas(basis);
  const picked = chosen ?? basis.recent.map(({ id }) => id);
  const sidos = new Set(picked.map((id) => known.get(id)?.sidoCode));
  return { chosen, without: without.filter((id) => sidos.has(known.get(id)?.sidoCode)) };
}

function toggled(choice: AreaChoice, scope: AreaScope, area: Area): AreaChoice {
  const picked = scope.picked.map(({ id }) => id);
  if (picked.includes(area.id))
    return {
      chosen: picked.filter((id) => id !== area.id),
      // 시도 전체를 껐는데 같은 시도의 시군구가 남아 있으면 곧바로 다시 켜진다. 뺀 것으로 적어 꺼진 채 둔다.
      without: area.sigungu === null ? [...new Set([...choice.without, area.id])] : choice.without
    };
  if (scope.added.some(({ id }) => id === area.id))
    return { chosen: choice.chosen, without: [...new Set([...choice.without, area.id])] };
  return {
    chosen: [...picked, area.id],
    without: choice.without.filter((id) => id !== area.id)
  };
}

/** 조회가 받는 지역 수에서 함께 켤 시도 전체가 설 자리를 뺀 것이다. */
const MOST_RECENT = maxEligibilityAreaSelection - 20;

/** 전국 지역 응답의 모든 지역이다. */
export const nationalAreas = ({ sidos, ungrouped }: NationalAreasV1Response): readonly Area[] =>
  [...sidos.flatMap(({ whole, areas }) => [whole ?? [], areas].flat()), ...ungrouped].map(
    ({ area }) => areaOf(area)
  );

/** 이름과 묶음의 원천을 합친다. 마감 전 공고가 없는 지역은 최근 넣은 지역이나 전국 지역에만 있을 수 있다. */
export function presentBasis(
  catalog: OpenAuctionSummaryV1Response,
  history: MyBidHistorySummaryV1Response,
  national: NationalAreasV1Response | null
): AreaBasis {
  return {
    recent: history.total.areas.slice(0, MOST_RECENT).map(({ area }) => areaOf(area)),
    catalog: (catalog.facets?.eligibilityAreas ?? []).map(({ area }) => areaOf(area)),
    nationwide: national === null ? [] : nationalAreas(national)
  };
}
