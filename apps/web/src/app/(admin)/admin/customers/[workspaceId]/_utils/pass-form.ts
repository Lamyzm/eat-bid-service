/**
 * @module 책임: 계정 켜기 폼과 연장 폼이 함께 쓰는 값과 판정을 소유한다. 고른 기간의 새 만료일, 폼 값이 보낼 수 있는 명령이 되는지를
 * 정하며 단추를 켜는 판정과 Enter 제출을 막는 판정이 같은 함수를 쓴다.
 */
import type { Temporal } from '@eatbid/domain';

import type { AccountPassGrantReason, AccountPassLength } from '@/api/operator';
import { previewExpiry } from '@/app/(admin)/admin/_utils/pass-dates';

/** 기간 칩 값이다. `until`은 달력으로 직접 고른 만료일이다. */
export type PassPeriod = '1' | '3' | '6' | '12' | 'until';

/** 기간 칩의 달 수다. */
export const PASS_MONTHS = ['1', '3', '6', '12'] as const;

/** 지난번 기간이 칩 하나와 같으면 그 칩이고, 아니면 가장 자주 파는 3달이다. */
export function initialPassPeriod(lastMonths: number | null): PassPeriod {
  const text = String(lastMonths);
  return PASS_MONTHS.find((value) => value === text) ?? '3';
}

/** 기간 칩과 `직접` 달력은 한 질문(얼마나)의 두 손잡이라 한 값으로 둔다. 달력 날은 `직접`을 골랐을 때만 쓴다. */
export interface PassTerm {
  readonly period: PassPeriod;
  readonly until: Temporal.PlainDate | null;
}

/** 기간을 세는 자리다. 살아 있는 이용권이 있으면 그 끝부터, 없으면 지금부터 센다. */
export interface PassBase {
  readonly now: Temporal.Instant;
  readonly liveEndsAt: string | null;
}

export interface PassFormValues {
  readonly term: PassTerm;
  readonly reason: AccountPassGrantReason | null;
  readonly payerName: string;
  readonly memo: string;
  /** 계정을 켤 때 함께 정하는 사업장 칸 수다. 비운 칸과 칸 수를 묻지 않는 연장 폼은 null이다. */
  readonly slots: number | null;
}

/** 연장 폼이 보내는 명령이다. 입금자·메모는 다듬어 비면 뺀다. */
export interface PassFormCommand {
  readonly length: AccountPassLength;
  readonly reason: AccountPassGrantReason;
  readonly payerName?: string;
  readonly memo?: string;
}

export interface EnableCommand extends PassFormCommand {
  readonly businessSlots: number;
}

/** 고른 기간의 새 만료일이다. `직접`인데 날을 고르지 않았으면 없다. */
export function passTermExpiry(term: PassTerm, base: PassBase): Temporal.PlainDate | null {
  if (term.period === 'until') return term.until;
  return previewExpiry({ ...base, months: Number(term.period) });
}

export function extendCommandOf(values: PassFormValues): PassFormCommand | null {
  const { period, until } = values.term;
  if (values.reason === null) return null;
  if (period === 'until' && until === null) return null;
  const payerName = values.payerName.trim();
  const memo = values.memo.trim();
  return {
    length:
      period === 'until' && until !== null
        ? { kind: 'until', expiresOn: until.toString() }
        : { kind: 'months', months: Number(period) },
    reason: values.reason,
    ...(payerName === '' ? {} : { payerName }),
    ...(memo === '' ? {} : { memo })
  };
}

/** 계정 켜기는 이용 기간과 사업장 칸 수를 한 번에 저장한다. 칸 수를 비웠으면 보내지 않는다. */
export function enableCommandOf(values: PassFormValues): EnableCommand | null {
  const command = extendCommandOf(values);
  return command === null || values.slots === null
    ? null
    : { ...command, businessSlots: values.slots };
}
