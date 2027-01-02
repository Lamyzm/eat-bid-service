/** @module 책임: 업체 전화번호를 출처마다 둔 칸의 형태와, 칸을 고치기 전에 화면이 본 것과 견주는 규칙을 소유한다(ADR 0160). */
import {
  operatorFirmPhoneFetchedSources,
  type OperatorFirmPhoneClearedReason,
  type OperatorFirmPhoneSource,
  type OperatorFirmPhoneSourceKind,
} from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import type { KstDate } from "../../../../procurement/domain/kst-day";

export interface SavedFirmPhone {
  readonly state: "saved";
  readonly source: OperatorFirmPhoneSource;
  readonly phoneNumber: string;
  readonly confirmedOn: KstDate | null;
  /** 전화에 쓰는 번호다. 업체마다 많아야 하나다. */
  readonly chosen: boolean;
  readonly updatedAt: Temporal.Instant;
}

export interface ClearedFirmPhone {
  readonly state: "cleared";
  readonly source: OperatorFirmPhoneSource;
  readonly reason: OperatorFirmPhoneClearedReason;
  readonly updatedAt: Temporal.Instant;
}

export type FirmPhoneEntry = SavedFirmPhone | ClearedFirmPhone;

/** 어디서 찾았는지 적지 않은 번호의 칸이다. 칸은 출처마다 하나라 비워 둘 수 없다. 옛 표의 번호를 옮긴 마이그레이션도 같은 글을 적었다. */
export const UNKNOWN_SOURCE = { kind: "other", text: "찾은 곳 모름" } as const satisfies OperatorFirmPhoneSource;

/** 통화하는 사람이 상대에게 말할 출처다. 모르면 null이다. 그대로 돌려주면 `찾은 곳 모름에서 번호를 봤다`고 읽게 된다. */
export const spokenSourceOf = (source: OperatorFirmPhoneSource): OperatorFirmPhoneSource | null =>
  source.kind === "other" && source.text === UNKNOWN_SOURCE.text ? null : source;

const FETCHED_SOURCES: ReadonlySet<OperatorFirmPhoneSourceKind> = new Set(operatorFirmPhoneFetchedSources);

/** 서버가 번호를 넣는 출처다. 지운 뒤에도 칸을 남겨야 넣은 번호가 다시 들어오지 않는다. */
export const isFetchedSource = (kind: OperatorFirmPhoneSourceKind): boolean => FETCHED_SOURCES.has(kind);

export const chosenPhone = (entries: readonly FirmPhoneEntry[]): SavedFirmPhone | null =>
  entries.find((entry): entry is SavedFirmPhone => entry.state === "saved" && entry.chosen) ?? null;

export const phoneEntryOf = (entries: readonly FirmPhoneEntry[], kind: OperatorFirmPhoneSourceKind): FirmPhoneEntry | null =>
  entries.find((entry) => entry.source.kind === kind) ?? null;

/** 누른 사람이 보던 칸이 지금 칸인가. 칸이 없던 화면은 null을 보낸다. */
export function isSeen(entry: FirmPhoneEntry | null, seen: Temporal.Instant | null): boolean {
  if (entry === null || seen === null) return entry === seen;
  return Temporal.Instant.compare(entry.updatedAt, seen) === 0;
}
