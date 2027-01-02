/**
 * @module 책임: 통화 결과 칸에 적은 것, 결과에 따라 저절로 잡히는 다시 연락할 날, 결과를 저장하면 생기는 일을 정하고 저장할 명령으로 바꾼다(#1693).
 */
import { Temporal } from '@eatbid/domain';

import type {
  OperatorCallDifficulty,
  OperatorCallResult,
  RecordOperatorCallResultCommand
} from '@/api/operator-calls';
import { CALL_RESULT_TEXT } from '@/app/(admin)/admin/firms/_call-firm/utils/contact-text';

import type { CallPhone } from './call-phone';

/** `picked`는 담당자가 직접 고른 날이다. 결과를 바꿔도 그대로 둔다. */
export interface ContactDay {
  readonly on: string | null;
  readonly picked: boolean;
}

export interface ResultDraft {
  readonly result: OperatorCallResult | null;
  readonly difficulties: readonly OperatorCallDifficulty[];
  readonly day: ContactDay;
  readonly memo: string;
}

/** 이미 잡아 둔 앞날의 약속은 처음부터 골라 둔다. 결과를 저장하면서 모르고 지우지 않게 한다. */
export function emptyDraft(nextContactOn: string | null, today: string): ResultDraft {
  return {
    result: null,
    difficulties: [],
    day: { on: promisedDay(nextContactOn, today), picked: false },
    memo: ''
  };
}

export function promisedDay(nextContactOn: string | null, today: string): string | null {
  return nextContactOn !== null && nextContactOn > today ? nextContactOn : null;
}

/** 통화 재료를 다시 읽어도 적던 것이 있으면 묻고 나간다. 저절로 잡힌 날은 적은 것이 아니다. */
export function isWritten({ result, difficulties, day, memo }: ResultDraft): boolean {
  return result !== null || difficulties.length > 0 || day.picked || memo.trim() !== '';
}

function dayAfter(today: string, days: number): string {
  return Temporal.PlainDate.from(today).add({ days }).toString();
}

/** 다시 걸어야 하는 결과면 내일로 잡는다. 직접 고른 날이나 이미 잡은 약속이 먼저다. */
export function dayForResult(
  day: ContactDay,
  result: OperatorCallResult,
  promised: string | null,
  today: string
): ContactDay {
  if (day.picked) return day;
  const again = result === 'later' || result === 'no-answer';
  return { on: promised ?? (again ? dayAfter(today, 1) : null), picked: false };
}

/** 결과 칸에서 바로 고르는 날들이다. `on`이 null이면 정하지 않는다. */
export function quickDays(today: string): {
  readonly tomorrow: string;
  readonly inThreeDays: string;
  readonly inOneWeek: string;
} {
  return {
    tomorrow: dayAfter(today, 1),
    inThreeDays: dayAfter(today, 3),
    inOneWeek: dayAfter(today, 7)
  };
}

export const RESULTS = Object.keys(CALL_RESULT_TEXT) as readonly OperatorCallResult[];

/** 저장하면 목록, 번호, 업체 표시가 어떻게 바뀌는지다. 바뀌는 것이 없으면 null이다. */
export function resultEffect(result: OperatorCallResult | null, phone: CallPhone): string | null {
  switch (result) {
    case 'record-sent':
    case 'not-interested':
      return '저장하면 전화할 곳에서 빠져요';
    case 'wrong-number':
      return phone === 'dialled' ? '저장하면 적어 둔 번호가 지워져요' : null;
    case 'refused':
      return phone === 'none'
        ? '저장하면 전화하지 않을 업체로 표시돼요'
        : '저장하면 번호가 지워지고 전화하지 않을 업체로 표시돼요';
    case 'later':
    case 'no-answer':
    case null:
      return null;
  }
}

/** 결과를 고르지 않았으면 null이다. */
export function resultCommand(draft: ResultDraft): RecordOperatorCallResultCommand | null {
  const { result } = draft;
  if (result === null) return null;
  const memo = draft.memo.trim();
  const details = { difficulties: [...draft.difficulties], memo: memo === '' ? null : memo };
  return result === 'refused'
    ? { ...details, result }
    : { ...details, result, nextContactOn: draft.day.on };
}
