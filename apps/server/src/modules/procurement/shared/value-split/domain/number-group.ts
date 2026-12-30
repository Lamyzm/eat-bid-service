/**
 * @module 책임: 사업자번호가 어느 계정의 묶음에 드는지 정하는 순수 규칙 하나를 소유한다(ADR 0148 결정 4).
 *
 * 묶음은 한 공고에서 서로 다른 값을 받아야 하는 사업자번호들이고, 번호 하나는 한 묶음에만 든다. 값 나누기와 운영자의 번호 묶기가 이 함수를 함께
 * 부른다. 규칙이 두 곳에 있으면 운영자가 미리 본 묶음과 실제로 값이 나뉘는 묶음이 어긋난다.
 */
import { Temporal } from "@eatbid/domain";

/** 번호 하나를 계정이 등록한 기록이다. 한 계정이 뺐다가 다시 등록하면 기록이 둘이다. */
export interface NumberRegistration {
  readonly registeredBusinessId: bigint;
  readonly workspaceId: bigint;
  readonly registeredAt: Temporal.Instant;
  /** 지금 등록해 둔 기록인가. 뺀 기록도 처음 등록한 시각을 알려 주므로 함께 받는다. */
  readonly active: boolean;
  /** 이 계정에 지금 이용권이 있는가. */
  readonly accountHasPass: boolean;
}

/** 번호 하나의 묶음을 정할 사실이다. */
export interface NumberGroupFacts {
  /** 운영자가 정한 계정이다(취소하지 않은 가장 나중 결정). 정하지 않았으면 null이다. */
  readonly decidedWorkspaceId: bigint | null;
  /** 모든 계정의 등록 기록이다. 뺀 기록도 든다. */
  readonly registrations: readonly NumberRegistration[];
}

/**
 * 번호가 드는 묶음의 기준 계정이다. 운영자 결정이 있으면 그 계정이고, 그 계정의 등록이나 이용권이 없어져도 바뀌지 않는다. 결정이 없으면 지금 이
 * 번호를 등록해 둔 이용권 계정 가운데 가장 먼저 등록한 계정이다. 등록 시각은 뺐다가 다시 등록해도 처음 시각이다. 그런 계정이 없으면 null이다.
 *
 * 같은 번호를 등록한 계정들을 합치지 않는다. 합치면 번호 하나의 등록으로 남의 묶음 순서가 달라진다.
 */
export function groupWorkspaceOf(facts: NumberGroupFacts): bigint | null {
  if (facts.decidedWorkspaceId !== null) return facts.decidedWorkspaceId;
  const candidates = new Set(facts.registrations.filter((entry) => entry.active && entry.accountHasPass).map((entry) => entry.workspaceId));
  let earliest: NumberRegistration | null = null;
  for (const entry of facts.registrations) {
    if (candidates.has(entry.workspaceId) && (earliest === null || registeredBefore(entry, earliest))) earliest = entry;
  }
  return earliest?.workspaceId ?? null;
}

/** 같은 시각이면 등록 번호가 작은 쪽이 먼저다. 읽는 순서에 따라 묶음이 달라지지 않게 한다. */
function registeredBefore(one: NumberRegistration, other: NumberRegistration): boolean {
  const compared = Temporal.Instant.compare(one.registeredAt, other.registeredAt);
  return compared === 0 ? one.registeredBusinessId < other.registeredBusinessId : compared < 0;
}
