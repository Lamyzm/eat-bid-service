/**
 * @module 책임: 연락 기록 저장의 다시 연락할 날 고르기 — 잡힌 날의 상태(없음·앞날·오늘이거나 지남), 고를 수 있는 칸, 처음 고른 칸,
 * 고른 칸을 계약의 `followUp`으로 옮기기 — 를 정한다(admin-ia spec §1.3). 서버도 같은 규칙으로 거절하지만 화면이 먼저 막는다.
 */
import { Temporal } from '@eatbid/domain';

import type { OperatorFollowUpChoice } from '@/api/operator';

/** 잡힌 날이 없거나, 오늘보다 뒤거나, 오늘이거나 지났다. 마지막 경우에만 새로 골라야 남길 수 있다. */
export type FollowUpStanding =
  | { readonly kind: 'none' }
  | { readonly kind: 'ahead'; readonly on: Temporal.PlainDate }
  | { readonly kind: 'due'; readonly on: Temporal.PlainDate };

export type FollowUpPick = 'keep' | 'plus3' | 'plus7' | 'pick' | 'clear';

export function followUpStanding(
  nextContactOn: string | null,
  today: Temporal.PlainDate
): FollowUpStanding {
  if (nextContactOn === null) return { kind: 'none' };
  const on = Temporal.PlainDate.from(nextContactOn);
  return Temporal.PlainDate.compare(on, today) > 0 ? { kind: 'ahead', on } : { kind: 'due', on };
}

/**
 * 고를 수 있는 칸이다. 오늘이거나 지났으면 `그대로`가 없다. 잡힌 날이 없으면 비울 날이 없어 `clear`를 두지 않고, `그대로`가
 * `정하지 않음`으로 불려 맨 끝에 온다 — 어느 경우든 `정하지 않음`이 끝 칸이다.
 */
export function followUpPicks(standing: FollowUpStanding): readonly FollowUpPick[] {
  switch (standing.kind) {
    case 'none':
      return ['plus3', 'plus7', 'pick', 'keep'];
    case 'ahead':
      return ['keep', 'plus3', 'plus7', 'pick', 'clear'];
    case 'due':
      return ['plus3', 'plus7', 'pick', 'clear'];
  }
}

/** 처음 골라 둔 칸이다. 앞날이 잡혀 있으면 그대로 둔다 — 기록 하나로 미래 약속이 사라지지 않는다. 오늘이거나 지났으면 비워 둔다. */
export function initialFollowUpPick(standing: FollowUpStanding): FollowUpPick | null {
  return standing.kind === 'due' ? null : 'keep';
}

/** `+3일`·`+7일`은 오늘부터 센다. 지난 날에서 세면 이미 지난 날이 다시 나온다. */
export function pickedDate(
  pick: FollowUpPick,
  today: Temporal.PlainDate,
  chosen: Temporal.PlainDate | null
): Temporal.PlainDate | null {
  if (pick === 'plus3') return today.add({ days: 3 });
  if (pick === 'plus7') return today.add({ days: 7 });
  if (pick === 'pick') return chosen;
  return null;
}

/** 고른 칸을 계약 값으로 옮긴다. `날짜 선택`에서 날을 아직 안 골랐으면 null이고 남기기를 막는다. */
export function followUpChoice(
  pick: FollowUpPick | null,
  today: Temporal.PlainDate,
  chosen: Temporal.PlainDate | null
): OperatorFollowUpChoice | null {
  if (pick === null) return null;
  if (pick === 'keep') return { kind: 'keep' };
  if (pick === 'clear') return { kind: 'clear' };
  const on = pickedDate(pick, today, chosen);
  return on === null ? null : { kind: 'set', on: on.toString() };
}

/**
 * 저장 폼이 들고 있는 다시 연락할 날 칸의 값이다. 칩과 `날짜 선택` 달력은 한 질문의 두 손잡이라 한 값으로 둔다 — 달력에서 날을 고르면
 * 그 칸의 빠짐 글도 함께 지워진다. `pick`이 undefined면 아직 고르지 않았다는 뜻이고 그때는 잡힌 날에서 처음 칸을 정한다. 남긴 뒤 날이
 * 바뀌어도 새 날에 맞는 처음 칸이 된다.
 */
export interface FollowUpDraft {
  readonly pick: FollowUpPick | null | undefined;
  readonly chosen: Temporal.PlainDate | null;
}

export const untouchedFollowUp: FollowUpDraft = { pick: undefined, chosen: null };

/** 지금 골라져 보이는 칸이다. 아직 고르지 않았으면 잡힌 날의 처음 칸이다. */
export function draftFollowUpPick(
  draft: FollowUpDraft,
  standing: FollowUpStanding
): FollowUpPick | null {
  return draft.pick === undefined ? initialFollowUpPick(standing) : draft.pick;
}

/**
 * 저장에 보낼 `followUp`이다. 날 칸이 닫힌 업체(`영업 안 함`)는 날을 건드리지 않는다. null이면 아직 고를 것이 남아 남기기를 막는다.
 */
export function draftFollowUpChoice(
  draft: FollowUpDraft,
  standing: FollowUpStanding,
  today: Temporal.PlainDate,
  closed: boolean
): OperatorFollowUpChoice | null {
  if (closed) return { kind: 'keep' };
  return followUpChoice(draftFollowUpPick(draft, standing), today, draft.chosen);
}
