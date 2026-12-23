/**
 * @module 책임: 할 일 줄 하나를 대상·판단 재료(내용·마지막 연락·날짜)·단추 글과 갈 곳으로 옮긴다(admin-ia README §5.1, spec §1.2, #701·#707·#712).
 *
 * 날은 서버가 답한 `today`(KST)로 잰다. 화면이 시계를 읽으면 같은 응답이 자정 근처에서 `오늘`과 `1일 지남`으로 갈린다.
 */
import { Temporal } from '@eatbid/domain';

import type {
  OperatorCustomerName,
  OperatorTask,
  OperatorTaskCustomer,
  OperatorTaskFirm,
  OperatorTaskKind,
  OperatorTaskLastContact
} from '@/api/operator';
import {
  buildCustomerAreaRoute,
  buildCustomerRoute,
  buildFirmRoute,
  type CustomerRoute,
  type FirmRoute
} from '@/routing/admin';
import { businessNumberDisplay } from '@/shared/lib/business-number-display';

import {
  NO_COUNTERPART_TEXT,
  sharedSummaryText
} from '@/app/(admin)/admin/_shared-customers/utils/present-shared';

const KST = 'Asia/Seoul';

type TaskHref = CustomerRoute | FirmRoute;

/** 묶음 머리와, 머리 아래 한 줄로 쓰는 그 묶음의 기준이다. 기준은 README §5.1 `줄에 생기는 조건`을 운영자 말로 줄였다. */
export const TASK_GROUP_TEXT: Readonly<
  Record<OperatorTaskKind, { readonly title: string; readonly criterion: string }>
> = {
  'new-customer': {
    title: '새 고객',
    criterion: '사업장을 등록했고 아직 이용권을 쓰지 않은 고객'
  },
  expiring: { title: '만료 7일 전', criterion: '이용권이 7일 안에 끝나는 고객' },
  expired: { title: '만료됨', criterion: '이용권이 끝난 지 14일 안인 고객' },
  'unset-area': {
    title: '지역 정할 사업장',
    criterion: '이용 중이거나 새 고객인데 넣을 지역을 모르는 사업장'
  },
  'follow-up': { title: '다시 연락', criterion: '다시 연락할 날이 오늘이거나 지난 고객·업체' }
};

export interface TaskRow {
  /** 줄을 구분하는 열쇠다. 한 고객이 여러 묶음에 있어도 묶음 안에서는 겹치지 않는다. */
  readonly key: string;
  readonly name: string;
  /** 이름 뒤의 작은 글(`고객 12`·`해들푸드 · 고객 12`·`업체 · 고객 12의 사업장`)이다. */
  readonly who: string;
  readonly content: string;
  readonly lastContact: string;
  readonly date: string;
  /** 날짜가 지났으면 주의 색을 쓴다. 색만으로 말하지 않게 글에도 `지남`이 있다. */
  readonly overdue: boolean;
  readonly href: TaskHref;
  /** 줄 끝 단추 글이다. 단추는 그 일을 하는 화면으로 갈 뿐이고, 쓰기는 그 화면의 기존 동작이 한다(PDR-0015 결정 1). */
  readonly action: string;
  /** 새 고객의 이용권 발급만 파란 단추다 — 받을지 정하는 일이 고객이 기다리는 유일한 일이다(시안 A). */
  readonly primary: boolean;
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

function dayText(date: Temporal.PlainDate, today: Temporal.PlainDate): string {
  const day = `${twoDigits(date.month)}-${twoDigits(date.day)}`;
  return date.year === today.year ? day : `${date.year}-${day}`;
}

function zonedOf(instant: string): Temporal.ZonedDateTime {
  return Temporal.Instant.from(instant).toZonedDateTimeISO(KST);
}

function momentText(instant: string, today: Temporal.PlainDate): string {
  const zoned = zonedOf(instant);
  return `${dayText(zoned.toPlainDate(), today)} ${twoDigits(zoned.hour)}:${twoDigits(zoned.minute)}`;
}

/** 날 수 차이다. 양수면 그날이 지났다. */
function daysPast(date: Temporal.PlainDate, today: Temporal.PlainDate): number {
  return date.until(today, { largestUnit: 'days' }).days;
}

/** `오늘`·`3일 지남`·`4일 남음`이다. 만료와 다시 연락이 같은 꼴로 남은 날을 말한다. */
function dueText(date: Temporal.PlainDate, today: Temporal.PlainDate): string {
  const past = daysPast(date, today);
  if (past === 0) return '오늘';
  return past > 0 ? `${past}일 지남` : `${-past}일 남음`;
}

/** 머리의 `12-11 08:02 기준`이다. */
export function asOfText(asOf: string, today: Temporal.PlainDate): string {
  return `${momentText(asOf, today)} 기준`;
}

/** 끝이 `12-16 0시`면 만료일은 `12-15`다(고객 목록과 같은 셈). `만료 12-15 · 4일 남음`처럼 남은 날을 붙인다. */
function expiryDate(endsAt: string, today: Temporal.PlainDate): string {
  const expiresOn = zonedOf(endsAt).toPlainDate().subtract({ days: 1 });
  return `만료 ${dayText(expiresOn, today)} · ${dueText(expiresOn, today)}`;
}

export function customerNameText(name: OperatorCustomerName): string {
  switch (name.kind) {
    case 'operator':
      return name.text;
    case 'business':
      return name.otherBusinessCount > 0
        ? `${name.label} 외 ${name.otherBusinessCount}`
        : name.label;
    case 'unnamed':
      return '이름 없음';
  }
}

const CHANNEL_TEXT: Readonly<Record<OperatorTaskLastContact['channel'], string>> = {
  phone: '전화',
  message: '문자·카톡'
};

export function lastContactText(
  contact: OperatorTaskLastContact | null,
  today: Temporal.PlainDate
): string {
  if (contact === null) return '–';
  return `${dayText(zonedOf(contact.writtenAt).toPlainDate(), today)} · ${CHANNEL_TEXT[contact.channel]}`;
}

type UnsetSupplier = Extract<OperatorTask, { kind: 'unset-area' }>['supplier'];

/** 지역을 모르는 까닭이다. 고객 화면 `사업장` 판의 같은 사실과 같은 말을 쓴다. */
export function unsetCauseText(supplier: UnsetSupplier): string {
  switch (supplier) {
    case 'unobserved':
      return '투찰 기록에서 아직 못 찾음';
    case 'linked':
      return '최근 12개월 투찰 없음';
    case 'conflict':
      return 'eaT 업체가 둘';
  }
}

/**
 * 업체가 둘이면 지역보다 업체를 먼저 정한다 — 정하고 나면 그 업체의 지난 투찰 지역이 앞서므로, 지역을 먼저 정하면 헛일이 된다
 * (state-words §3.2 `firm.ambiguous`). 그래서 그 줄은 넣을 지역 판이 아니라 고객 화면 머리로 간다.
 */
function unsetHref(workspaceId: string, supplier: UnsetSupplier): CustomerRoute {
  return supplier === 'conflict'
    ? buildCustomerRoute(workspaceId)
    : buildCustomerAreaRoute(workspaceId);
}

/** `다시 연락 12-08 · 3일 지남`, 오늘이면 `· 오늘`이다. */
function followUpDate(
  nextContactOn: string,
  today: Temporal.PlainDate
): { readonly text: string; readonly overdue: boolean } {
  const on = Temporal.PlainDate.from(nextContactOn);
  return {
    text: `다시 연락 ${dayText(on, today)} · ${dueText(on, today)}`,
    overdue: daysPast(on, today) > 0
  };
}

/**
 * 지역 줄의 단위는 사업장이다. 이름은 eaT 상호, 상호가 없으면 고객 이름, 둘 다 없을 때만 사업자번호다 — 번호만 굵게 보이면 누구에게
 * 연락할지 모르고, 같은 번호를 가진 두 고객 줄이 같은 줄로 읽힌다(README §5.1 "상호(또는 고객 이름) 먼저"). 상호가 없어 고객 이름을
 * 이름으로 쓸 때만 뒤 작은 글에 사업자번호를 남겨 한 고객의 사업장 여럿을 가른다. 상호가 있으면 상호가 이미 사업장을 가른다.
 */
function unsetWho(
  task: Extract<OperatorTask, { kind: 'unset-area' }>
): Pick<TaskRow, 'name' | 'who'> {
  const customerNo = `고객 ${task.customer.workspaceId}`;
  const businessNo = `사업장 ${businessNumberDisplay(task.businessNumber)}`;
  const named = task.customer.name.kind === 'unnamed' ? null : customerNameText(task.customer.name);
  if (task.businessLabel !== null) {
    return { name: task.businessLabel, who: [named, customerNo].filter(Boolean).join(' · ') };
  }
  if (named !== null) return { name: named, who: `${businessNo} · ${customerNo}` };
  return { name: businessNumberDisplay(task.businessNumber), who: customerNo };
}

/** 업체 줄의 이름 뒤 글이다. 업체가 고객 사업장이면 첫 고객을 붙인다(README §5.1 `고객 12의 사업장`). */
function firmWho(firm: OperatorTaskFirm): string {
  const [first] = firm.ourCustomers;
  if (first === undefined) return '업체';
  const others = firm.ourCustomerCount - 1;
  return others > 0
    ? `업체 · 고객 ${first.workspaceId} 외 ${others}곳의 사업장`
    : `업체 · 고객 ${first.workspaceId}의 사업장`;
}

function customerRow(
  customer: OperatorTaskCustomer,
  today: Temporal.PlainDate
): Pick<TaskRow, 'name' | 'who' | 'lastContact'> {
  return {
    name: customerNameText(customer.name),
    who: `고객 ${customer.workspaceId}`,
    lastContact: lastContactText(customer.lastContact, today)
  };
}

/** 새 고객 줄 `내용`이다. 같은 사업자번호 고객 수 뒤에 함께 넣은 고객을 잇는다. 서버가 요약을 싣지 않았으면(옛 서버) 앞 조각만이다. */
function newCustomerContent(task: Extract<OperatorTask, { kind: 'new-customer' }>): string {
  const parts = [
    task.sameNumberCustomerCount > 0
      ? `같은 사업자번호 다른 고객 ${task.sameNumberCustomerCount}곳`
      : null,
    // 세었는데 함께 넣은 고객이 없으면 그 사실을 쓴다 — 받을지 정할 때 가장 좋은 재료다. 옛 서버라 요약이 없을 때(`undefined`)와 같은 글이면 안 된다.
    task.shared === undefined ? null : (sharedSummaryText(task.shared) ?? NO_COUNTERPART_TEXT)
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? '–' : parts.join(' · ');
}

const FOLLOW_UP_ACTION = '연락 기록 남기기';

export function taskRow(task: OperatorTask, today: Temporal.PlainDate): TaskRow {
  switch (task.kind) {
    case 'new-customer':
      return {
        key: `new-${task.customer.workspaceId}`,
        ...customerRow(task.customer, today),
        content: newCustomerContent(task),
        date: `등록 ${momentText(task.registeredAt, today)}`,
        overdue: false,
        href: buildCustomerRoute(task.customer.workspaceId),
        action: '이용권 발급',
        primary: true
      };
    case 'expiring':
    case 'expired':
      return {
        key: `${task.kind}-${task.customer.workspaceId}`,
        ...customerRow(task.customer, today),
        content: '–',
        date: expiryDate(task.endsAt, today),
        overdue: false,
        href: buildCustomerRoute(task.customer.workspaceId),
        action: task.kind === 'expiring' ? '연장' : '다시 발급',
        primary: false
      };
    case 'unset-area':
      return {
        key: `unset-${task.registeredBusinessId}`,
        ...unsetWho(task),
        content: unsetCauseText(task.supplier),
        lastContact: lastContactText(task.customer.lastContact, today),
        date: `등록 ${dayText(zonedOf(task.registeredAt).toPlainDate(), today)}`,
        overdue: false,
        href: unsetHref(task.customer.workspaceId, task.supplier),
        action: task.supplier === 'conflict' ? '업체 고르기' : '지역 정하기',
        primary: false
      };
    case 'follow-up': {
      const date = followUpDate(task.nextContactOn, today);
      if (task.target.kind === 'customer') {
        const { customer } = task.target;
        return {
          key: `follow-customer-${customer.workspaceId}`,
          ...customerRow(customer, today),
          content: '–',
          date: date.text,
          overdue: date.overdue,
          href: buildCustomerRoute(customer.workspaceId),
          action: FOLLOW_UP_ACTION,
          primary: false
        };
      }
      const { firm } = task.target;
      return {
        key: `follow-firm-${firm.supplierPartyId}`,
        name: firm.label ?? '상호 없음',
        who: firmWho(firm),
        content: '–',
        lastContact: lastContactText(firm.lastContact, today),
        date: date.text,
        overdue: date.overdue,
        // 업체에 잡은 날은 업체 화면에서 기록을 남겨 푼다(spec §1.4). 그 업체가 고객 사업장이어도 고객 화면이 아니다.
        href: buildFirmRoute(firm.supplierPartyId),
        action: FOLLOW_UP_ACTION,
        primary: false
      };
    }
  }
}
