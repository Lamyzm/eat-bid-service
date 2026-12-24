/**
 * @module 책임: 하루 개찰 공고 하나의 상태 — 개찰 전, 명단 대기, 유찰, 낙찰, 결과 모름 — 를 정하는 규칙과 그 상태별 건수 셈을 소유한다
 * (ADR 0134 결정 3·5). 공고 줄과 시도별 건수가 이 한 규칙을 쓴다.
 */
import { Temporal } from "@eatbid/domain";

import { rosterPublished } from "../../shared/roster-publication/application/roster-publication";
import { bySidoCount } from "./sido-order";

export type OpeningDayState = "scheduled" | "roster-pending" | "failed" | "awarded" | "unknown";

/** 상태를 정하는 관측이다. 공고 하나나, 네 칸이 모두 같은 공고 묶음 하나를 말한다. */
export interface OpeningDayStateFacts {
  /** 공고에 적힌 개찰 **예정** 시각이다. */
  readonly scheduledOpeningAt: Temporal.Instant;
  /** eaT가 낸 낙찰 결정이 있다. 하한 이상 최저가로 셈한 낙찰이 아니다. */
  readonly awarded: boolean;
  /** 원천 공고 상태가 `유찰`이다. */
  readonly sourceFailed: boolean;
  /** 명단에 업체 줄이 하나라도 있다. eaT는 명단을 공개하기 전에도 빈 명단을 보내므로 빈 명단은 받지 못한 것이다(ADR 0041). */
  readonly rosterObserved: boolean;
}

/**
 * 순서가 규칙이다. 시각 판정이 관측보다 먼저다 — 명단이나 낙찰이 자료에 이미 있어도 공개 전이면 말하지 않는다.
 *
 * 1. 개찰 예정 시각 전이면 `scheduled`, 예정 + 20분 전이면 `roster-pending`이다.
 * 2. eaT가 낸 낙찰 결정이 있으면 `awarded`다. 하한 이상 최저가로 셈한 낙찰은 원천과 0.86% 다르다.
 * 3. eaT 공고 상태가 유찰이면 `failed`다. 명단으로 유찰을 셈하지 않는다 — 빈 명단은 유찰과 명단 공개 전이 똑같이 생겼다(PDR-0040 `서버에 넘기는 조건`).
 * 4. 명단을 받지 못했으면 `roster-pending`, 받았는데 낙찰 표시가 없으면 `unknown`이다.
 */
export function openingDayStateOf(facts: OpeningDayStateFacts, asOf: Temporal.Instant): OpeningDayState {
  if (Temporal.Instant.compare(asOf, facts.scheduledOpeningAt) < 0) return "scheduled";
  if (!rosterPublished(facts.scheduledOpeningAt, asOf)) return "roster-pending";
  if (facts.awarded) return "awarded";
  if (facts.sourceFailed) return "failed";
  return facts.rosterObserved ? "unknown" : "roster-pending";
}

export type OpeningDayStateCounts = Readonly<Record<OpeningDayState, number>>;

export interface OpeningDaySidoCountsRecord {
  /** 공고지역을 번역하지 못한 공고는 null인 한 묶음이다. */
  readonly sidoCodeValueId: bigint | null;
  readonly counts: OpeningDayStateCounts;
}

/** 묶음마다 상태를 정해 시도별로 더한다. 줄의 상태와 같은 함수를 쓰므로 단추의 수와 그림의 수가 갈리지 않는다. */
export function countStatesBySido(
  groups: readonly (OpeningDayStateFacts & { readonly sidoCodeValueId: bigint | null; readonly count: number })[],
  asOf: Temporal.Instant,
): readonly OpeningDaySidoCountsRecord[] {
  const bySido = new Map<bigint | null, { count: number; readonly counts: Record<OpeningDayState, number> }>();
  for (const group of groups) {
    const sido = bySido.get(group.sidoCodeValueId)
      ?? { count: 0, counts: { scheduled: 0, "roster-pending": 0, failed: 0, awarded: 0, unknown: 0 } };
    sido.count += group.count;
    sido.counts[openingDayStateOf(group, asOf)] += group.count;
    bySido.set(group.sidoCodeValueId, sido);
  }
  return [...bySido]
    .map(([sidoCodeValueId, sido]) => ({ sidoCodeValueId, ...sido }))
    .sort(bySidoCount)
    .map(({ sidoCodeValueId, counts }) => ({ sidoCodeValueId, counts }));
}
