/**
 * @module 책임: 사업장별 추천을 어디에서 여는지(칸, 목록 위의 이름, 두지 않음)와, 펼쳤을 때 표와 사업장 하나의 목록 가운데 무엇을 보일지 정한다(PDR-0053 결정 4).
 */

/** 표를 두는 가장 적은 사업장 수다. 세 곳까지는 첫 화면의 목록에 값이 나란히 선다. */
const TABLE_FROM = 4;

/** `table`은 옆 칸 하나를 두고 표를 연다. `names`는 칸 없이 목록 위의 사업장 이름을 눌러 연다. `none`은 둘 다 없다. */
export type FirmPlace = 'none' | 'names' | 'table';

/**
 * @param registered 계정에 등록한 사업장 수다. 머리에서 고른 수가 아니라서, 사업장을 고르는 동안 칸이 나타나거나 사라지지 않는다. 못 읽었으면 null이고, 그때는 칸을
 * 두어 사업장을 못 읽었다는 것과 다시 읽는 단추를 그 자리에 보인다.
 */
export function firmPlace(registered: number | null): FirmPlace {
  if (registered === null) return 'table';
  if (registered <= 1) return 'none';
  return registered < TABLE_FROM ? 'names' : 'table';
}

export type FirmView =
  | { readonly kind: 'table' }
  | {
      readonly kind: 'firm';
      readonly businessId: string;
      /** 한 단계 앞이 표인지 첫 화면의 목록인지다. */
      readonly back: 'table' | 'list';
    };

/**
 * 머리에서 한 곳만 골랐으면 표로 견줄 것이 없어 바로 그 사업장의 목록이다.
 * @param shownIds 머리에서 고른 사업장이다. 사업장을 못 읽었으면 비어 있고, 그때는 표의 자리에서 못 읽은 까닭을 말한다.
 * @param onlyId 주소에 적힌 사업장이다. 보이는 사업장이 아니면 없는 것으로 본다.
 */
export function firmView(
  place: FirmPlace,
  shownIds: readonly string[],
  onlyId: string | null
): FirmView {
  const chosen = onlyId !== null && shownIds.includes(onlyId) ? onlyId : null;
  const hasTable = place === 'table' && shownIds.length !== 1;
  if (hasTable)
    return chosen === null
      ? { kind: 'table' }
      : { kind: 'firm', businessId: chosen, back: 'table' };
  return { kind: 'firm', businessId: chosen ?? shownIds[0] ?? '', back: 'list' };
}
