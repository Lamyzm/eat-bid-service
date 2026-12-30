/**
 * @module 책임: 고객 한 명의 이용권 기록, 사업장 칸 수 기록, 계정 쪽 기록(사업장 등록·빼기, 넣을 지역, 새 고객에서 빼기)을 시각순 한 목록으로 합치고
 * 줄마다 무엇을, 자세한 글, 처리자, 취소할 수 있는지를 만든다(admin-area §6.6·§7.1, ADR 0094 결정 4, ADR 0146).
 */
import { Temporal } from '@eatbid/domain';

import type {
  AccountPassEvent,
  AccountPassGrantReason,
  AccountPassTerminationReason,
  OperatorAccountPass,
  OperatorBusinessSlotChange,
  OperatorCustomerChange
} from '@/api/operator';
import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';
import {
  GRANT_REASON_TEXT,
  TERMINATION_REASON_TEXT,
  expiryText
} from '@/app/(admin)/admin/customers/_utils/present-customer';

import {
  changeActorText,
  changeDetailText,
  changeTitleText,
  type AreaNameOf,
  type BusinessLabelOf
} from './present-change';

export interface HistoryEntry {
  readonly key: string;
  readonly at: string;
  readonly title: string;
  readonly detail: string | null;
  readonly actor: string;
  /** 지금 취소할 수 있는 기간을 만든 줄에만 있다. 기한은 서버가 정한다. */
  readonly cancel: { readonly accountPassId: string; readonly deadline: string } | null;
}

interface HistorySource {
  readonly board: OperatorAccountPass;
  readonly slotChanges: readonly OperatorBusinessSlotChange[];
  readonly accountChanges: readonly OperatorCustomerChange[];
  readonly areaNameOf: AreaNameOf;
  readonly businessLabelOf: BusinessLabelOf;
  readonly today: Temporal.PlainDate;
}

interface TimedEntry {
  readonly at: string;
  readonly entry: HistoryEntry;
}

/** 새것부터다. 같은 시각이면 이용권 기록, 칸 수, 계정 쪽 차례다. */
export function historyEntriesOf(source: HistorySource): readonly HistoryEntry[] {
  const { board, slotChanges, accountChanges, areaNameOf, businessLabelOf, today } = source;
  const grantedSlots = slotsByGrant(board.events, slotChanges);
  const merged: TimedEntry[] = [
    ...board.events.map((event) => ({
      at: event.occurredAt,
      entry: passEntry(event, board, grantedSlots.get(event.occurredAt) ?? null, today)
    })),
    ...slotChanges
      .filter((change) => !grantedSlots.has(change.changedAt))
      .map((change) => ({ at: change.changedAt, entry: slotEntry(change, today) })),
    ...accountChanges.map((change) => ({
      at: change.occurredAt,
      entry: accountEntry(change, areaNameOf, businessLabelOf, today)
    }))
  ];
  return merged
    .toSorted((left, right) => Temporal.Instant.compare(right.at, left.at))
    .map(({ entry }) => entry);
}

/** 계정을 켜며 함께 정한 칸 수다. 서버가 두 기록에 같은 시각을 남기므로 한 줄로 합친다. */
function slotsByGrant(
  events: readonly AccountPassEvent[],
  slotChanges: readonly OperatorBusinessSlotChange[]
): ReadonlyMap<string, number> {
  const granted = new Set(
    events.filter((event) => event.kind === 'granted').map((event) => event.occurredAt)
  );
  return new Map(
    slotChanges
      .filter((change) => granted.has(change.changedAt))
      .map((change) => [change.changedAt, change.slots])
  );
}

function passEntry(
  event: AccountPassEvent,
  board: OperatorAccountPass,
  slots: number | null,
  today: Temporal.PlainDate
): HistoryEntry {
  const next = event.nextEndsAt === null ? null : expiryText(event.nextEndsAt, today);
  const canceled = event.kind === 'canceled';
  return {
    key: `pass-${event.kind}-${event.accountPassId}-${event.occurredAt}`,
    at: momentText(event.occurredAt, today),
    title: joined([
      passTitle(event, board.events),
      event.kind === 'granted' || event.kind === 'extended' ? lengthText(event, board) : null,
      reasonText(event),
      slots === null ? null : `${slots}칸`
    ]),
    detail:
      joined([
        next === null ? null : `만료일 ${next}${canceled ? '로 돌아감' : ''}`,
        event.payerName === null ? null : `입금자 ${event.payerName}`,
        event.memo
      ]) || null,
    actor: event.actorPrincipalId === null ? '옮기기' : '운영자',
    cancel: cancelOf(event, board)
  };
}

function joined(parts: readonly (string | null)[]): string {
  return parts.filter((part) => part !== null).join(' · ');
}

function passTitle(event: AccountPassEvent, events: readonly AccountPassEvent[]): string {
  switch (event.kind) {
    case 'migrated':
      return '이용권 옮겨 옴';
    case 'granted':
      return '계정 켜기';
    case 'extended':
      return '연장';
    case 'terminated':
      return '계정 끄기';
    case 'canceled': {
      const made = events.find(
        ({ accountPassId, kind }) =>
          accountPassId === event.accountPassId && (kind === 'granted' || kind === 'extended')
      );
      return made?.kind === 'granted' ? '계정 켜기 취소' : '연장 취소';
    }
  }
}

/** 그 기간이 정확히 몇 달이면 그 수다. 날짜를 직접 골랐으면 달 수가 없고 만료일이 대신 말한다. */
function lengthText(event: AccountPassEvent, board: OperatorAccountPass): string | null {
  const pass = board.passes.find(({ accountPassId }) => accountPassId === event.accountPassId);
  if (pass === undefined || event.nextEndsAt === null) return null;
  const start = kstDateOfText(pass.startsAt);
  const end = kstDateOfText(event.nextEndsAt);
  for (let months = 1; months <= 12; months += 1) {
    if (start.add({ months }).equals(end)) return `${months}달`;
  }
  return null;
}

function isTerminationReason(reason: string): reason is AccountPassTerminationReason {
  return Object.hasOwn(TERMINATION_REASON_TEXT, reason);
}

function isGrantReason(reason: string): reason is AccountPassGrantReason {
  return Object.hasOwn(GRANT_REASON_TEXT, reason);
}

/** 끄는 사유와 켜는 사유는 같은 `correction`이어도 묶음이 달라 사건 종류를 보고 고른다. */
function reasonText({ kind, reason }: AccountPassEvent): string | null {
  if (reason === null) return null;
  if (kind === 'terminated') {
    return isTerminationReason(reason) ? TERMINATION_REASON_TEXT[reason] : null;
  }
  return isGrantReason(reason) ? GRANT_REASON_TEXT[reason] : null;
}

/** 서버가 취소 기한을 붙여 준 기간이 가장 나중 기간이다. 그 기간을 만든 줄 하나에만 취소를 둔다. */
function cancelOf(event: AccountPassEvent, board: OperatorAccountPass): HistoryEntry['cancel'] {
  if (event.kind !== 'granted' && event.kind !== 'extended') return null;
  const pass = board.passes.find(({ accountPassId }) => accountPassId === event.accountPassId);
  if (pass === undefined || pass.cancelableUntil === null) return null;
  return {
    accountPassId: pass.accountPassId,
    // 오늘 켠 기간은 그날 자정까지, 뒤에 이은 기간은 시작할 때까지 취소할 수 있다(admin-area §7.1).
    deadline: pass.cancelableUntil === pass.startsAt ? '시작 전까지' : '오늘 안'
  };
}

function slotEntry(change: OperatorBusinessSlotChange, today: Temporal.PlainDate): HistoryEntry {
  return {
    key: `slots-${change.changedAt}`,
    at: momentText(change.changedAt, today),
    title:
      change.previousSlots === null
        ? `사업장 ${change.slots}칸으로 정함`
        : `사업장 칸 ${change.previousSlots} → ${change.slots}`,
    detail: null,
    actor: '운영자',
    cancel: null
  };
}

function accountEntry(
  change: OperatorCustomerChange,
  areaNameOf: AreaNameOf,
  businessLabelOf: BusinessLabelOf,
  today: Temporal.PlainDate
): HistoryEntry {
  return {
    key:
      change.kind === 'new-customer-dismissed'
        ? `dismissed-${change.occurredAt}`
        : `${change.kind}-${change.registeredBusinessId}-${change.occurredAt}`,
    at: momentText(change.occurredAt, today),
    title: changeTitleText(change),
    detail: changeDetailText(change, areaNameOf, businessLabelOf),
    actor: changeActorText(change),
    cancel: null
  };
}
