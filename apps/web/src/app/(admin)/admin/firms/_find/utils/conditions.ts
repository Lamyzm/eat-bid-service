/** @module 책임: 주소의 조건 가운데 처음과 달라진 것과, 까닭마다의 켜고 끄기를 화면에 적을 글과 주소에서 바꿀 값으로 만든다(#1676). */
import type { OperatorFirmSetAsideReason } from '@/api/operator';
import {
  EVERY_PLACE,
  type FirmListChange,
  type FirmListSearch
} from '@/app/(admin)/admin/firms/_utils/firm-list-search';

import { firstSort, type FindView } from './find-view';
import type { SetAsideText } from './rule-text';
import { sameSort, sortName } from './sort-text';

export type ReasonText = (reason: OperatorFirmSetAsideReason) => SetAsideText;

/** 처음 조건과 달라진 것 하나다. `undo`를 주소에 넣으면 그것만 되돌아간다. */
export interface ChangedCondition {
  readonly id: string;
  readonly label: string;
  readonly undo: FirmListChange;
}

export const FIRST_CONDITIONS: FirmListChange = { shown: null, sort: null };

function without(search: FirmListSearch, reason: OperatorFirmSetAsideReason): FirmListChange {
  return { shown: search.shown.filter((candidate) => candidate !== reason) };
}

export function changedConditions(
  view: FindView,
  search: FirmListSearch,
  textOf: ReasonText
): readonly ChangedCondition[] {
  const shown = view.reasons
    .filter((reason) => search.shown.includes(reason))
    .map((reason) => ({
      id: reason,
      label: textOf(reason).show,
      undo: without(search, reason)
    }));
  return isFirstSort(view)
    ? shown
    : [...shown, { id: 'sort', label: sortName(view.sort), undo: { sort: null } }];
}

/** 켜져 있으면 그 까닭의 업체를 뺀다. `toggle`은 켜고 끄는 값을 뒤집는다. */
export interface ReasonSwitch {
  readonly reason: OperatorFirmSetAsideReason;
  readonly label: string;
  readonly hidden: boolean;
  readonly toggle: FirmListChange;
}

export function reasonSwitches(
  view: FindView,
  search: FirmListSearch,
  textOf: ReasonText
): readonly ReasonSwitch[] {
  return view.reasons.map((reason) => {
    const hidden = !search.shown.includes(reason);
    return {
      reason,
      label: textOf(reason).hide,
      hidden,
      toggle: hidden ? { shown: [...search.shown, reason] } : without(search, reason)
    };
  });
}

/** 목록 이름 옆에 적는 글이다. 어떤 순서로 섰는지는 처음 순서일 때만 적는다. 바꾼 순서는 그 옆의 해제 단추에 이름이 있다. */
export function headNote(view: FindView): string | null {
  if (view.searching) return '목록에서 뺀 업체도 함께 찾아요';
  if (view.place?.customers) return `고객 ${view.place.customers}`;
  return view.shape === 'list' && view.listed.length > 1 && isFirstSort(view)
    ? sortName(view.sort)
    : null;
}

/** 업체가 한 곳도 없을 때 넓힐 수 있는 것 하나다. 묶음을 먼저 넓히고, 이미 모든 업체면 지역을 넓힌다. */
export function widerSearch(
  view: FindView
): { readonly label: string; readonly change: FirmListChange } | null {
  if (view.group !== 'all') return { label: '모든 업체 보기', change: { group: 'all' } };
  return view.place === null ? null : { label: '전체 보기', change: { place: EVERY_PLACE } };
}

function isFirstSort(view: FindView): boolean {
  return sameSort(view.sort, firstSort(view.grouping));
}
