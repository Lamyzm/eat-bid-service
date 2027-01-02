/** @module 책임: 주소의 조건 가운데 처음과 달라진 것과, 까닭마다의 켜고 끄기를 화면에 적을 글과 주소에서 바꿀 값으로 만든다(#1676). */
import type { OperatorFirmSetAsideReason } from '@/api/operator';
import {
  CONTACT_FILTERS,
  EVERY_PLACE,
  type ContactFilter,
  type FirmListChange,
  type FirmListSearch
} from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';

import type { FindView } from './find-view';
import type { SetAsideText } from './rule-text';
import { sameSort, sortName } from './sort-text';

export type ReasonText = (reason: OperatorFirmSetAsideReason) => SetAsideText;

/** 처음 조건과 달라진 것 하나다. `undo`를 주소에 넣으면 그것만 되돌아간다. */
export interface ChangedCondition {
  readonly id: string;
  readonly label: string;
  readonly undo: FirmListChange;
}

export const FIRST_CONDITIONS: FirmListChange = {
  shown: null,
  contact: null,
  phone: null,
  sort: null
};

const PHONE_NAME = '전화번호 있는 업체만';

const CONTACT_NAME: Readonly<Record<ContactFilter, string>> = {
  contacted: '연락한 업체만',
  due: '오늘까지 연락할 업체만'
};

/** 연락 조건을 켜고 끄면 처음 순서가 달라진다. 고른 순서를 지워 새 조건의 처음 순서로 보인다. */
function toggleContact(search: FirmListSearch, filter: ContactFilter): FirmListChange {
  const on = search.contact.includes(filter);
  return {
    contact: on
      ? search.contact.filter((candidate) => candidate !== filter)
      : [...search.contact, filter],
    sort: null
  };
}

/**
 * 까닭을 켜고 꺼도 보고 있던 곳에 머문다. 곳을 고르지 않은 주소는 조건에 남은 업체가 가장 많은 곳을 보여, 그대로 두면 다른 곳으로 옮겨 가고 서랍에 적은
 * 수와 늘어난 업체 수가 달라진다.
 */
function changeShown(view: FindView, shown: FirmListSearch['shown']): FirmListChange {
  return { shown, place: view.place?.key ?? EVERY_PLACE };
}

function without(
  view: FindView,
  search: FirmListSearch,
  reason: OperatorFirmSetAsideReason
): FirmListChange {
  return changeShown(
    view,
    search.shown.filter((candidate) => candidate !== reason)
  );
}

export function changedConditions(
  view: FindView,
  search: FirmListSearch,
  textOf: ReasonText
): readonly ChangedCondition[] {
  const contact = CONTACT_FILTERS.filter(
    (filter) => view.contactsRead && search.contact.includes(filter)
  ).map((filter) => ({
    id: filter,
    label: CONTACT_NAME[filter],
    undo: toggleContact(search, filter)
  }));
  const shown = view.reasons
    .filter((reason) => search.shown.includes(reason))
    .map((reason) => ({
      id: reason,
      label: textOf(reason).show,
      undo: without(view, search, reason)
    }));
  const phone =
    view.phonesRead && search.phone
      ? [{ id: 'phone', label: PHONE_NAME, undo: { phone: null } }]
      : [];
  return [
    ...contact,
    ...phone,
    ...shown,
    ...(isFirstSort(view) ? [] : [{ id: 'sort', label: sortName(view.sort), undo: { sort: null } }])
  ];
}

/** 서랍의 켜고 끄기 하나다. `toggle`은 켜고 끄는 값을 뒤집는다. */
export interface ConditionSwitch {
  readonly id: string;
  readonly label: string;
  readonly on: boolean;
  readonly disabled: boolean;
  /** 이것 하나를 켜고 끌 때 달라지는 업체 수다. 세지 않는 조건이면 null이다. */
  readonly count: number | null;
  readonly toggle: FirmListChange;
}

/** 연락 조건은 켜면 그런 업체만 남고, 까닭은 켜져 있으면 그런 업체를 뺀다. 이름이 그 차이를 말한다. */
export function conditionSwitches(
  view: FindView,
  search: FirmListSearch,
  textOf: ReasonText
): readonly ConditionSwitch[] {
  const contact = CONTACT_FILTERS.map((filter) => ({
    id: filter,
    label: CONTACT_NAME[filter],
    on: view.contactsRead && search.contact.includes(filter),
    disabled: !view.contactsRead,
    count: null,
    toggle: toggleContact(search, filter)
  }));
  const reasons = view.reasons.map((reason) => {
    const on = !search.shown.includes(reason);
    return {
      id: reason,
      label: textOf(reason).hide,
      on,
      disabled: false,
      count: view.reasonCounts === null ? null : (view.reasonCounts.get(reason) ?? 0),
      toggle: on ? changeShown(view, [...search.shown, reason]) : without(view, search, reason)
    };
  });
  const phone = {
    id: 'phone',
    label: PHONE_NAME,
    on: view.phonesRead && search.phone,
    disabled: !view.phonesRead,
    count: null,
    toggle: { phone: !search.phone }
  };
  return [...contact, phone, ...reasons];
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
  return sameSort(view.sort, view.firstSort);
}
