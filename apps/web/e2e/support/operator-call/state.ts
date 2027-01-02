/**
 * @module 책임: 운영자가 업체와의 통화를 기록하는 화면(#1689)의 fixture 상태 — 담은 차례, 맡은 사람, 번호, 통화, 표시, 연락 기록 — 를 한곳에 들고 바꾼다.
 * 목록, 업체 한 곳, 연락 기록이 같은 상태를 읽어야 한 화면에서 바꾼 것이 다른 화면에 보인다. `/__reset`이 처음으로 되돌린다.
 *
 * 업체, 번호, 담당자는 모두 지어낸 것이다.
 */
import type {
  OperatorCallFirm,
  OperatorFirmCall,
  OperatorFirmDeclineChange,
  OperatorFirmPhoneEntry,
  OperatorListedFirm,
  OperatorNote
} from '@eatbid/contracts/api/v1/operator';

import {
  CUSTOMER_AREA_CODE_VALUE_ID,
  CUSTOMER_ITEM,
  firmList
} from '../operator-firm-list-fixture';
import { BROWSE_FIRM, OTHER_FIRM } from '../operator-firms-fixture';

/** 시험 시계(`test-clock.ts`)의 오늘이다. */
export const TODAY = '2026-12-30';
export const NOW = '2026-12-30T06:00:00Z';
const HOLD_THROUGH = '2027-01-01';
export const ME = '71';
export const OTHER = '72';

const LIST = firmList();
const LISTED = new Map(LIST.firms.map((firm) => [firm.supplierPartyId, firm]));
export const AREAS = LIST.areas;
export const PERIOD = LIST.period;

interface FirmFacts {
  /** 출처마다 적은 번호다. 전화에 쓰는 것은 많아야 하나다. */
  phones: OperatorFirmPhoneEntry[];
  nextContactOn: string | null;
  lastContact: OperatorCallFirm['lastContact'];
  holder: OperatorCallFirm['holder'];
  openCall: OperatorCallFirm['openCall'];
  seatRecordFirms: OperatorCallFirm['seatRecordFirms'];
  /** 끝난 통화다. 늦은 것이 먼저다. */
  calls: OperatorFirmCall[];
  changes: OperatorFirmDeclineChange[];
  notes: OperatorNote[];
}

/** 먼저 나온 것의 차례로 묶는다. */
function groupsBy<T>(values: readonly T[], keyOf: (value: T) => string): readonly (readonly T[])[] {
  const groups = new Map<string, T[]>();
  for (const value of values) {
    const key = keyOf(value);
    groups.set(key, [...(groups.get(key) ?? []), value]);
  }
  return [...groups.values()];
}

const seatKey = (firm: OperatorListedFirm) =>
  `${firm.mainAreaCodeValueId} ${firm.items.kind === 'known' ? firm.items.items.join(' ') : firm.items.kind}`;

/** 좁은 칸에서 두 줄이 되는 상호다. */
const isLong = (label: string | null) => (label?.length ?? 0) >= 12;

/** 처음에 담긴 업체다. 같은 지역과 품목 둘이 있는 묶음 셋과 상호가 긴 업체 하나다. */
function firstOrder(): readonly string[] {
  const groups = groupsBy(
    LIST.firms.filter(
      (firm) =>
        firm.supplierLabel !== null &&
        firm.setAside.length === 0 &&
        firm.items.kind === 'known' &&
        firm.nextRankCount > 3 &&
        firm.standing?.awardedFew === true &&
        !isCustomerSeat(firm)
    ),
    seatKey
  );
  return [
    ...groups
      .filter((firms) => firms.length > 1)
      .slice(0, 3)
      .flatMap((firms) => firms.filter(({ supplierLabel }) => !isLong(supplierLabel)).slice(0, 2)),
    ...groups
      .flat()
      .filter(({ supplierLabel }) => isLong(supplierLabel))
      .slice(0, 1)
  ].map(({ supplierPartyId }) => supplierPartyId);
}

function isCustomerSeat(firm: OperatorListedFirm | undefined): boolean {
  return (
    firm?.mainAreaCodeValueId === CUSTOMER_AREA_CODE_VALUE_ID &&
    firm.items.kind === 'known' &&
    firm.items.items.includes(CUSTOMER_ITEM)
  );
}

function emptyFacts(): FirmFacts {
  return {
    phones: [],
    nextContactOn: null,
    lastContact: null,
    holder: null,
    openCall: null,
    seatRecordFirms: [],
    calls: [],
    changes: [],
    notes: []
  };
}

const phone = (
  tail: number,
  kind: 'procurement-registry' | 'food-sales-permit' | 'bizno' | 'naver-map',
  chosen = true
): OperatorFirmPhoneEntry => ({
  state: 'saved',
  phoneNumber: `042-000-${String(tail).padStart(4, '0')}`,
  source: { kind },
  confirmedOn: '2026-12-28',
  chosen,
  updatedAt: '2026-12-28T02:00:00Z'
});

const wrongPhone: OperatorFirmPhoneEntry = {
  state: 'cleared',
  source: { kind: 'procurement-registry' },
  reason: 'wrong-number',
  updatedAt: '2026-12-28T05:00:00Z'
};

/** 마지막 연락이 통화면 그 통화도 끝난 통화에 있다. */
function callOfLastContact(contact: FirmFacts['lastContact'] | undefined): OperatorFirmCall[] {
  if (contact?.kind !== 'call') return [];
  const { principalId, at, result } = contact;
  return [
    {
      callId: '8700',
      principalId,
      startedAt: at,
      endedAt: at,
      result,
      difficulties: ['choosing-value', 'time'],
      noteId: null
    }
  ];
}

/** 차례마다 다른 처지를 준다. 번호부터 찾을 업체가 둘이다. */
function firstFacts(order: readonly string[]): Map<string, FirmFacts> {
  const given: readonly Partial<FirmFacts>[] = [
    {
      phones: [phone(11, 'procurement-registry', false), phone(1, 'naver-map')],
      holder: { principalId: ME, throughOn: HOLD_THROUGH }
    },
    { phones: [phone(2, 'procurement-registry')] },
    {
      phones: [phone(3, 'procurement-registry')],
      nextContactOn: TODAY,
      lastContact: { kind: 'call', result: 'later', at: '2026-12-28T05:10:00Z', principalId: ME },
      seatRecordFirms: [
        { supplierPartyId: '5900', supplierLabel: '보기유통 900', sentOn: '2026-12-29' }
      ]
    },
    {
      phones: [wrongPhone, phone(24, 'food-sales-permit', false), phone(14, 'bizno', false)],
      holder: { principalId: OTHER, throughOn: HOLD_THROUGH }
    },
    {
      phones: [phone(5, 'naver-map')],
      openCall: { callId: '8801', principalId: OTHER, startedAt: '2026-12-30T05:52:00Z' },
      holder: { principalId: OTHER, throughOn: HOLD_THROUGH }
    },
    {
      nextContactOn: '2027-01-06',
      lastContact: {
        kind: 'note',
        channel: 'message',
        at: '2026-12-29T01:20:00Z',
        principalId: OTHER
      }
    },
    {
      phones: [phone(7, 'procurement-registry')],
      lastContact: {
        kind: 'call',
        result: 'no-answer',
        at: '2026-12-29T07:40:00Z',
        principalId: ME
      }
    }
  ];
  const facts = new Map(
    order.map((id, index) => [
      id,
      { ...emptyFacts(), ...given[index], calls: callOfLastContact(given[index]?.lastContact) }
    ])
  );
  for (const firm of LIST.firms)
    if (firm.setAside.includes('declined'))
      facts.set(firm.supplierPartyId, {
        ...emptyFacts(),
        changes: [
          {
            declined: true,
            reason: '다른 곳을 쓰고 있음',
            changedAt: '2026-12-10T02:00:00Z',
            changedByPrincipalId: OTHER
          }
        ]
      });
  return facts;
}

const FIRST_ORDER = firstOrder();
let order: readonly string[] = FIRST_ORDER;
let facts = firstFacts(FIRST_ORDER);
let lastCallId = 8900;
let ticks = 0;

export function resetOperatorCalls(): void {
  order = FIRST_ORDER;
  facts = firstFacts(FIRST_ORDER);
}

/** 되돌려도 번호는 이어진다. 앞 시험이 연 통화의 주소가 새 통화를 가리키지 않는다. */
export function takeCallId(): string {
  lastCallId += 1;
  return String(lastCallId);
}

/** 쓸 때마다 조금씩 늦은 시각이다. 앞에 쓴 것과 시각이 같으면 그사이 바뀐 것을 가려내지 못한다. */
export function tick(): string {
  ticks += 1;
  return new Date(Date.parse(NOW) + ticks * 1000).toISOString().replace('.000Z', 'Z');
}

/** 그 담당자가 끝내지 않은 통화다. */
export function openCalls(principalId: string) {
  return [...facts].flatMap(([id, { openCall }]) =>
    openCall?.principalId === principalId ? [[id, openCall] as const] : []
  );
}

/** 그 통화의 업체다. */
export function callOwner(callId: string): string | null {
  const owner = [...facts].find(
    ([, { openCall, calls }]) =>
      openCall?.callId === callId || calls.some((call) => call.callId === callId)
  );
  return owner?.[0] ?? null;
}

export function isKnownFirm(id: string): boolean {
  return LISTED.has(id) || id === BROWSE_FIRM.supplierPartyId || id === OTHER_FIRM.supplierPartyId;
}

export function firmOf(id: string) {
  const listed = LISTED.get(id);
  if (listed === undefined)
    return [BROWSE_FIRM, OTHER_FIRM].find(({ supplierPartyId }) => supplierPartyId === id)!;
  return {
    supplierPartyId: id,
    supplierLabel: listed.supplierLabel,
    businessNumber: `900${id.padStart(7, '0')}`
  };
}

export const listedOf = (id: string) => LISTED.get(id) ?? null;
export const factsOf = (id: string): FirmFacts => facts.get(id) ?? emptyFacts();
export const isDeclined = (id: string) => factsOf(id).changes[0]?.declined === true;

export function change(id: string, over: Partial<FirmFacts>): void {
  facts = new Map(facts).set(id, { ...factsOf(id), ...over });
}

/** 전화에 쓰는 번호다. */
export function phoneOf(id: string): OperatorCallFirm['phone'] {
  const chosen = factsOf(id).phones.find((entry) => entry.state === 'saved' && entry.chosen);
  if (chosen?.state !== 'saved') return null;
  const { phoneNumber, source, confirmedOn, updatedAt } = chosen;
  return { phoneNumber, source, confirmedOn, updatedAt };
}

/** 담은 차례다. 서버처럼 번호가 있는 업체가 먼저이고, 그 안에서 같은 지역과 품목의 업체는 먼저 나온 업체 뒤에 모은다. */
export function currentOrder(): readonly string[] {
  const bySeat = (ids: readonly string[]) =>
    groupsBy(ids, (id) => {
      const listed = LISTED.get(id);
      return listed?.items.kind === 'known' && listed.mainAreaCodeValueId !== null
        ? seatKey(listed)
        : `업체 ${id}`;
    }).flat();
  const hasPhone = (id: string) => phoneOf(id) !== null;
  return [...bySeat(order.filter(hasPhone)), ...bySeat(order.filter((id) => !hasPhone(id)))];
}

export function setOrder(next: readonly string[]): void {
  order = next;
}

export function callFirmOf(id: string): OperatorCallFirm {
  const { changes: _changes, notes: _notes, calls: _calls, phones: _phones, ...rest } = factsOf(id);
  return {
    ...rest,
    phone: phoneOf(id),
    supplierPartyId: id,
    supplierLabel: firmOf(id).supplierLabel,
    listed: listedOf(id),
    declined: isDeclined(id),
    seatCustomers: isCustomerSeat(LISTED.get(id))
      ? [{ workspaceId: '21', name: { kind: 'operator', text: '김가람' } }]
      : []
  };
}

/** 연락한 적이 있거나 다시 연락할 날이 잡힌 업체다. */
export function contactedFirms() {
  return [...facts].flatMap(([supplierPartyId, { lastContact, nextContactOn }]) =>
    lastContact === null && nextContactOn === null
      ? []
      : [
          {
            supplierPartyId,
            contacted: lastContact !== null,
            lastContactedOn: lastContact?.at.slice(0, 10) ?? null,
            nextContactOn
          }
        ]
  );
}

export function holdFor(id: string, principalId: string): void {
  change(id, { holder: { principalId, throughOn: HOLD_THROUGH } });
}
