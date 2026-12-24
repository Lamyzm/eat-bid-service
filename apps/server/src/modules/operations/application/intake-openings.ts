/**
 * @module 책임: 전국 개찰 예정 수 — 서버 시계의 KST 오늘(없으면 14일 안의 다음 개찰일)에 개찰할 공고를 회차 요약에서 공고지역 시도별로
 * 세는 use case와 그 typed failure를 소유한다(#1243). 홈 `오늘 전국 개찰` 칸이 쓴다.
 *
 * 원천을 열린 공고 snapshot이 아니라 회차 요약으로 둔 까닭: snapshot을 만드는 정기 수집은 "오늘과 입찰기간이 겹치는 공고"만 목록에서 읽으므로
 * 어제 이전에 마감하고 오늘 개찰하는 공고가 활성 build에 없을 수 있다. 회차 요약은 공고마다 최신 개정본 한 줄을 명단 유무와 상관없이 싣고, 개찰
 * 시각은 eaT 공고 상세의 개찰 일시라 개찰 전에도 있다. 캐시는 두지 않는다 — 읽기가 (build, 개찰 시각) 색인 범위 두 번이다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { MartBuildLineage } from "../../procurement/application/mart-build-lineage";
import { kstDate, kstDayStart, type KstDate } from "../../procurement/domain/kst-day";
import { KST_TIME_ZONE } from "../../procurement/domain/kst-month";
import type { IntakeTodayReader, IntakeTodaySidoRecord } from "./intake-today-reader";

/** 오늘 개찰이 없을 때 다음 개찰일을 찾는 날 수다. 공개 계약 `intakeOpeningsLookaheadDays`와 같다. */
export const INTAKE_OPENINGS_LOOKAHEAD_DAYS = 14;
/** 개찰 예정 공고를 고르는 규칙(격리 제외, 공고취소 제외, KST 날짜 경계, 다음 개찰일 창)의 판이다(AGENTS 7). */
export const INTAKE_OPENINGS_CALCULATION_VERSION = "intake-openings-2";

/** 회차 요약을 읽지 못했다. 공개 응답은 `DEPENDENCY_UNAVAILABLE` 503 하나다. */
export class IntakeOpeningsUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Intake openings storage is unavailable", { cause });
    this.name = "IntakeOpeningsUnavailable";
  }
}

export interface IntakeOpenings {
  readonly asOf: Temporal.Instant;
  readonly lineage: MartBuildLineage | null;
  /** 창 안에 개찰이 없거나 활성 build가 없으면 null이다. */
  readonly opening: {
    readonly day: KstDate;
    readonly today: boolean;
    readonly total: number;
    readonly sidos: readonly IntakeTodaySidoRecord[];
    readonly unknownRegionCount: number;
  } | null;
}

function kstDayOf(instant: Temporal.Instant): KstDate {
  return kstDate(instant.toZonedDateTimeISO(KST_TIME_ZONE).toPlainDate().toString());
}

export class ReadIntakeOpenings {
  constructor(private readonly reader: IntakeTodayReader, private readonly clock: Clock) {}

  execute(): Effect.Effect<IntakeOpenings, IntakeOpeningsUnavailable> {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.read(asOf),
      catch: (cause) => new IntakeOpeningsUnavailable(cause),
    });
  }

  private async read(asOf: Temporal.Instant): Promise<IntakeOpenings> {
    const today = kstDayOf(asOf);
    const from = kstDayStart(today);
    // 회차 요약은 결과 갈래와 같은 mart다. 기준을 한 번 정해 수와 계보가 같은 build를 말하게 한다.
    const build = await this.reader.activeBuild("results");
    if (build === null) return { asOf, lineage: null, opening: null };
    const { lineage, rounds } = build;
    const counted = await this.reader.openings({
      rounds,
      from,
      // 오늘을 포함해 14일 뒤 하루까지다 — 토요일이면 월요일, 긴 연휴도 덮는다.
      until: from.add({ hours: 24 * (INTAKE_OPENINGS_LOOKAHEAD_DAYS + 1) }),
      asOf,
    });
    if (counted.dayStart === null) return { asOf, lineage, opening: null };
    const day = kstDayOf(counted.dayStart);
    return {
      asOf,
      lineage,
      opening: { day, today: day === today, total: counted.total, sidos: counted.sidos, unknownRegionCount: counted.unknownRegionCount },
    };
  }
}
