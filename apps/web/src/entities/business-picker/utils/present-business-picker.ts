/**
 * @module 책임: 여러 곳 사업장 고르기(홈·결과·공고 상세가 함께 씀)의 순수 규칙 — 목록 차례, 줄 표지, 단추 글, 적용할 값 — 을 정한다(PDR-0035 결정 2,
 * PDR-0036 결정 3, #1177). 화면 글은 여기서 한 번 짓고 부품은 그리기만 한다.
 */
import { formatCount } from '@/shared/lib/number-format';

/**
 * 고르기의 두 쓰임이다. `account`는 홈·결과 — 계정의 사업장을 좁혀 보며 맨 위 `전체 사업장`이 기본값이다. `auction`은 공고 상세 — 이 공고에
 * 넣은 사업장이 앞에 서고, 처음 고른 사업장이 결론·숫자 카드의 기준이라 전체로 돌아가는 줄이 없다.
 */
export type PickerMode = 'account' | 'auction';

export interface PickerBusiness {
  readonly businessId: string;
  readonly name: string;
  /** 계정에 투찰 기록이 없는 사업장이다. 홈·결과 고르기 줄에 `기록 없음`이 붙는다. 모르면 비워 둔다(지어내지 않는다). */
  readonly hasRecord?: boolean;
  /** 이 공고에 넣은 사업장이다. 공고 상세 고르기에서 앞에 서고 `이 공고에 넣음`이 붙는다. */
  readonly placed?: boolean;
}

/** 공고 상세는 이 공고에 넣은 사업장을 앞에 세운다. 같은 무리 안의 차례는 받은 그대로다(안정 정렬). 홈·결과는 받은 차례 그대로다. */
export function orderPickerBusinesses(
  mode: PickerMode,
  businesses: readonly PickerBusiness[]
): readonly PickerBusiness[] {
  if (mode === 'account') return businesses;
  return businesses.toSorted(
    (left, right) => Number(right.placed === true) - Number(left.placed === true)
  );
}

/** 줄 오른쪽 작은 표지다. 표지가 없는 줄은 null이다. */
export function pickerTag(mode: PickerMode, business: PickerBusiness): string | null {
  if (mode === 'auction') return business.placed === true ? '이 공고에 넣음' : null;
  return business.hasRecord === false ? '기록 없음' : null;
}

/**
 * 단추 글이다. `lead`는 이름 앞의 흐린 이름표(공고 상세 한 곳 고름의 `기준 사업장`)다. `rest`는 이름 뒤의 `외 N곳`이다 — 긴 이름이 폭을 넘으면
 * 이름만 줄이고 `외 N곳`은 남겨, 몇 곳을 골랐는지가 잘리지 않게 한다(#1177 인수 기준 "단추 글이 잘리지 않는다").
 */
export interface PickerTriggerText {
  readonly lead: string | null;
  readonly text: string;
  readonly rest: string | null;
}

/**
 * 단추 글을 짓는다. 홈·결과는 전체면 `전체 사업장 · N곳`, 한 곳이면 그 이름, 여럿이면 처음 고른 곳을 앞세운 `청솔푸드 외 N곳`이다(#1177 인수
 * 기준 — 고른 곳이 몇이어도 단추 폭 안에 든다). 공고 상세는 한 곳이면 `기준 사업장` 이름표와 그 이름, 여럿이면 `사업장 N곳`이다(PDR-0036 결정 3).
 */
export function pickerTriggerText(
  mode: PickerMode,
  selected: readonly string[],
  businesses: readonly PickerBusiness[]
): PickerTriggerText {
  const names = selected
    .map((id) => businesses.find((business) => business.businessId === id)?.name)
    .filter((name): name is string => name !== undefined);
  const [first] = names;
  if (mode === 'auction') {
    if (names.length > 1)
      return { lead: null, text: `사업장 ${formatCount(names.length, '곳')}`, rest: null };
    return { lead: '기준 사업장', text: first ?? '', rest: null };
  }
  if (first === undefined || names.length === businesses.length)
    return {
      lead: null,
      text: `전체 사업장 · ${formatCount(businesses.length, '곳')}`,
      rest: null
    };
  if (names.length === 1) return { lead: null, text: first, rest: null };
  return { lead: null, text: first, rest: `외 ${formatCount(names.length - 1, '곳')}` };
}

/**
 * 펼침을 열 때의 체크다. 홈·결과에서 아무것도 고르지 않은 값은 전체라 모든 줄이 체크된 채로 연다. 계정에 없는 id(지워진 사업장·남의 번호)는
 * 버린다.
 */
export function pendingOnOpen(
  mode: PickerMode,
  applied: readonly string[],
  businesses: readonly PickerBusiness[]
): readonly string[] {
  const known = applied.filter((id) => businesses.some((business) => business.businessId === id));
  if (mode === 'account' && known.length === 0)
    return businesses.map((business) => business.businessId);
  return known;
}

/** 줄 하나를 누른 뒤의 체크다. 새로 고른 곳은 끝에 붙어 고른 차례가 남는다. */
export function togglePending(pending: readonly string[], businessId: string): readonly string[] {
  return pending.includes(businessId)
    ? pending.filter((id) => id !== businessId)
    : [...pending, businessId];
}

/** `전체 사업장` 줄을 누른 뒤의 체크다. 모두 체크돼 있으면 모두 풀고, 아니면 목록 차례로 모두 고른다. */
export function toggleAllPending(
  pending: readonly string[],
  businesses: readonly PickerBusiness[]
): readonly string[] {
  return pending.length === businesses.length
    ? []
    : businesses.map((business) => business.businessId);
}

/**
 * 닫을 때 적용할 값이다. null이면 적용하지 않고 원래 값을 둔다.
 * - 홈·결과: 모두 고르거나 하나도 고르지 않으면 전체(빈 목록)로 돌아간다 — 주소에서 `biz`가 빠진다.
 * - 공고 상세: 하나도 고르지 않으면 적용하지 않는다. 결론 줄과 숫자 카드는 기준 사업장이 없으면 그릴 수 없다.
 */
export function appliedOnClose(
  mode: PickerMode,
  pending: readonly string[],
  businesses: readonly PickerBusiness[]
): readonly string[] | null {
  if (mode === 'auction') return pending.length === 0 ? null : pending;
  if (pending.length === 0 || pending.length === businesses.length) return [];
  return pending;
}

/**
 * 펼침 머리·아래 줄의 고른 수 글이다. 하나도 없으면 홈·결과는 안내를, 공고 상세는 빈 글을 낸다. 시안의 `N곳 고름`은 소리 내 읽으면 상처의
 * `고름`으로 들려(#1177 소리 내 읽기 리뷰) 국내 서비스가 쓰는 `N곳 선택`으로 쓴다.
 */
export function pendingCountText(mode: PickerMode, pending: readonly string[]): string {
  if (pending.length > 0) return `${formatCount(pending.length, '곳')} 선택`;
  return mode === 'account' ? '한 곳 이상 고르세요' : '';
}
