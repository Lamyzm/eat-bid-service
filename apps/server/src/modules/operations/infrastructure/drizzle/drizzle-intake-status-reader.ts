/**
 * @module 책임: 수집 표지 port를 갈래별 수집 사실·활성 build SQL 실행과 행 매핑으로 구현한다(ADR 0121 결정 4).
 *
 * 매핑은 좁히기만 한다. 갈래 행이 빠졌거나 값이 계약 밖이면 추측해 메우지 않고 예외로 올려 503이 되게 한다 — 화면은 그것을
 * `unknown`으로 그린다. 틀린 `fresh`보다 모른다고 말하는 편이 낫다(AGENTS 3).
 */
import type { Temporal } from "@eatbid/domain";
import type { SQL } from "drizzle-orm";

import { identifier, instantOf, rows } from "../../../account/infrastructure/drizzle/account-sql";
import type {
  IntakeJudgeWindowRecord,
  IntakeLane,
  IntakeLaneRecord,
  IntakeStatusReader,
  IntakeStatusRecord,
} from "../../application/intake-status-reader";
import { intakeStatusQuery } from "./intake-status-sql";

export interface IntakeStatusDatabase {
  execute(query: SQL): Promise<unknown>;
}

type WindowJson = Readonly<{
  mode: string;
  judge_weekdays_only: boolean;
  judge_start_hour: number | null;
  judge_end_hour: number | null;
}>;

type LaneRow = Readonly<{
  lane: string;
  modes: readonly WindowJson[];
  last_published_at: string | null;
  running_since: string | null;
  open_auction_build_id: string | null;
  round_summary_build_id: string | null;
  notices_through: string | null;
  results_through: string | null;
}>;

function windowOf(json: WindowJson): IntakeJudgeWindowRecord {
  return {
    mode: json.mode,
    judgeWeekdaysOnly: json.judge_weekdays_only,
    judgeStartHour: json.judge_start_hour,
    judgeEndHour: json.judge_end_hour,
  };
}

function laneOf(found: readonly LaneRow[], lane: IntakeLane): IntakeLaneRecord {
  const row = found.find((candidate) => candidate.lane === lane);
  if (row === undefined) throw new TypeError(`Intake lane ${lane} is missing`);
  return {
    lane,
    modes: row.modes.map(windowOf),
    lastPublishedAt: row.last_published_at === null ? null : instantOf(row.last_published_at),
    runningSince: row.running_since === null ? null : instantOf(row.running_since),
  };
}

function buildIdOf(value: string | null | undefined): bigint | null {
  return value === null || value === undefined ? null : identifier(value);
}

export class DrizzleIntakeStatusReader implements IntakeStatusReader {
  constructor(private readonly database: IntakeStatusDatabase) {}

  async read(asOf: Temporal.Instant): Promise<IntakeStatusRecord> {
    const found = rows<LaneRow>(await this.database.execute(intakeStatusQuery(asOf)));
    const first = found[0];
    return {
      notices: laneOf(found, "notices"),
      results: laneOf(found, "results"),
      visible: {
        openAuctionBuildId: buildIdOf(first?.open_auction_build_id),
        roundSummaryBuildId: buildIdOf(first?.round_summary_build_id),
        noticesThrough: first?.notices_through === null || first?.notices_through === undefined ? null : instantOf(first.notices_through),
        resultsThrough: first?.results_through === null || first?.results_through === undefined ? null : instantOf(first.results_through),
      },
    };
  }
}
