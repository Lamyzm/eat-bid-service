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
