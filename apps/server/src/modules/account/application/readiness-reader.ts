/**
 * @module 책임: 고객 `내 계정` 준비 상태가 읽는 사실(등록 사업장별 첫 eaT 관측, 이용권 줄)의 읽기 port와 실패 타입을 소유한다
 * (ADR 0096 결정 1, #693).
 *
 * 새 표·쓰기는 없다. 사업장 목록 port(`AccountRepository.listBusinesses`)와 나눈 이유는 바뀌는 이유가 달라서다 — 이쪽은 확장 연결과
 * 이용권이라는 준비 순서의 사실을 한 시점에 함께 읽어야 하고, 사업장 목록은 원본 대조 결과를 싣는다.
 */
import type { Temporal } from "@eatbid/domain";

import type { PassPeriodRecord } from "../../entitlement/domain/pass-standing";

/** 회수하지 않은 등록 사업장 하나와 이 계정의 그 사업장으로 확장이 eaT에서 처음 읽은 시각이다. 없으면 `null`(연결 전)이다. */
export interface ReadinessBusinessRecord {
  readonly registeredBusinessId: bigint;
  readonly firstEatObservedAt: Temporal.Instant | null;
}

export interface ReadinessFacts {
  /** 등록 순서다. */
  readonly businesses: readonly ReadinessBusinessRecord[];
  /** 취소하지 않은 이용권 줄 전부다. 살아 있는지는 `passStanding`이 정한다. */
  readonly passes: readonly PassPeriodRecord[];
}

export interface ReadinessReader {
  /**
   * 두 사실을 한 문장(한 스냅샷)으로 읽는다. 따로 읽으면 그 사이의 발급·등록이 한쪽에만 보여 준비 순서가 어긋난 응답이 된다.
   */
  read(workspaceId: bigint): Promise<ReadinessFacts>;
}

/** 읽기 실패다. 지어낸 기본값(사업장 없음·이용권 없음)으로 200을 내지 않고 503으로 올린다(spec §2.1). */
export class ReadinessDependencyUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Readiness reader is unavailable", { cause });
    this.name = "ReadinessDependencyUnavailable";
  }
}
