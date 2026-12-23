/**
 * @module 책임: 업체 성적 port를 활성 `value_model_score` build의 그 업체 줄을 읽는 SQL 하나와 행 매핑으로 구현한다(#444, ADR 0123).
 *
 * 서버는 mart를 읽기만 한다. 활성 build는 build 원장(`mart.build`)이 정한다 — 줄에 적힌 계산 build가 아니다(옮겨 온 줄도 공개 중이다).
 */
import { canonicalDecimal, krw, type Money } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { instantOf, UTC_INSTANT_FORMAT } from "../../../account/infrastructure/drizzle/account-sql";
import {
  ValueCheckScoreRowsInvalid,
  type ValueCheckScoreReader,
  type ValueCheckScoreRecord,
  type ValueCheckScoreRowRecord,
  type ValueModelId,
} from "../../application/value-check-score-reader";
import type { ReplayFigures } from "../../domain/value-check-verdict";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { bigintValue } from "./postgres-row-values";

export interface ValueCheckScoreDatabase {
  execute(query: SQL): Promise<unknown>;
}

type ScoreRow = Readonly<{
  build_id: string;
  month: string;
  model_id: ValueModelId;
  model_version: string | null;
  outcome: "computed" | "below-memory-minimum" | "no-model";
  auction_count: number;
  expected_wins: string | null;
  replay_wins: number | null;
  expected_amount: string | null;
  replay_amount: string | null;
  actual_expected_wins: string;
  actual_replay_wins: number;
  actual_expected_amount: string;
  actual_replay_amount: string;
  wins_difference_low: string | null;
  wins_difference_high: string | null;
  amount_difference_low: string | null;
  amount_difference_high: string | null;
  calc_version: string;
  computed_at: string;
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

function won(amount: string): Money {
  return krw(canonicalDecimal(amount, 2));
}

function figures(expectedWins: string, replayWins: number, expectedAmount: string, replayAmount: string): ReplayFigures {
  return {
    expectedWins: canonicalDecimal(expectedWins, 6),
    replayWins,
    expectedAmount: won(expectedAmount),
    replayAmount: won(replayAmount),
  };
}

/** 모델 숫자다. 값을 냈으면(`computed`) 버전·숫자·구간이 다 있다 — DB check가 지킨다. 하나라도 빠지면 값을 내지 않은 것으로 읽는다. */
function modelOf(row: ScoreRow): ValueCheckScoreRowRecord["model"] {
  const {
    model_version: version, expected_wins: expectedWins, replay_wins: replayWins,
    expected_amount: expectedAmount, replay_amount: replayAmount,
    wins_difference_low: winsLow, wins_difference_high: winsHigh,
    amount_difference_low: amountLow, amount_difference_high: amountHigh,
  } = row;
  if (
    row.outcome !== "computed" || version === null || expectedWins === null || replayWins === null
    || expectedAmount === null || replayAmount === null || winsLow === null || winsHigh === null
    || amountLow === null || amountHigh === null
  ) return null;
  // 구간은 통계 근사라 부동소수로 옮긴다(도메인 `StatisticInterval`). 금액·건수는 exact 값 그대로 둔다.
  return {
    ...figures(expectedWins, replayWins, expectedAmount, replayAmount),
    modelVersion: version,
    winsDifference: { low: Number(winsLow), high: Number(winsHigh) },
    amountDifference: { low: Number(amountLow), high: Number(amountHigh) },
  };
}

function rowRecord(row: ScoreRow): ValueCheckScoreRowRecord {
  return {
    month: row.month,
    modelId: row.model_id,
    auctionCount: row.auction_count,
    outcome: row.outcome,
    actual: figures(row.actual_expected_wins, row.actual_replay_wins, row.actual_expected_amount, row.actual_replay_amount),
    model: modelOf(row),
  };
}

/** PK(build_id, supplier_party_id, …)의 앞 두 열로 닿는다. 활성 build는 mart마다 하나다. `party`는 `= 번호` 또는 `any(배열)` 조건이다. */
function scoreRowsQuery(party: SQL): SQL {
  return sql`
      select score.build_id::text as build_id,
             score.supplier_party_id::text as supplier_party_id,
             to_char(score.award_month_kst, 'YYYY-MM') as month,
             score.model_id, score.model_version, score.outcome, score.auction_count,
             score.expected_wins::text as expected_wins, score.replay_wins,
             score.expected_amount::text as expected_amount, score.replay_amount::text as replay_amount,
             score.actual_expected_wins::text as actual_expected_wins, score.actual_replay_wins,
             score.actual_expected_amount::text as actual_expected_amount,
             score.actual_replay_amount::text as actual_replay_amount,
             score.wins_difference_low::text as wins_difference_low,
             score.wins_difference_high::text as wins_difference_high,
             score.amount_difference_low::text as amount_difference_low,
             score.amount_difference_high::text as amount_difference_high,
             score.calc_version,
             to_char(score.computed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as computed_at
        from mart.build build
        join mart.value_model_score score on score.build_id = build.build_id
       where build.mart_name = 'value_model_score' and build.status = 'active'
         and score.supplier_party_id ${party}
         and score.source = 'replay'
       order by score.supplier_party_id, score.award_month_kst, score.model_id`;
}

/** 이번 달 선정이 보는 성적 달 수다(재생 기본 기간과 같다). */
const SELECTION_MONTHS = 12;

/**
 * 업체 성적의 끝 12달 줄만 남긴다. 운영자가 영업 상담에서 그 업체를 2·3년으로 넣어도(#1041) 값 받는 업체의 선정 사슬이 같은 12달에서
 * 시작하게 한다 — 기간을 고른 일이 업체가 받는 값을 바꾸면 안 된다.
 */
function latestMonths(scoreRows: readonly ScoreRow[]): readonly ScoreRow[] {
  const last = scoreRows.reduce((late, row) => row.month > late ? row.month : late, "");
  const [year = "0", month = "1"] = last.split("-");
  const index = Number(year) * 12 + Number(month) - 1 - (SELECTION_MONTHS - 1);
  const from = `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
  return scoreRows.filter((row) => row.month >= from);
}

function recordOf(scoreRows: readonly ScoreRow[]): ValueCheckScoreRecord | null {
  const first = scoreRows[0];
  if (first === undefined) return null;
  const latest = scoreRows.reduce((late, row) => row.computed_at > late.computed_at ? row : late, first);
  return {
    buildId: bigintValue(first.build_id),
    calculationVersion: latest.calc_version,
    computedAt: instantOf(latest.computed_at),
    rows: scoreRows.map(rowRecord),
  };
}

/** 업체 하나의 줄을 옮긴다. 계약을 어긴 줄이 있으면 그 업체의 답만 `ValueCheckScoreRowsInvalid`다. */
function firmAnswerOf(scoreRows: readonly ScoreRow[]): ValueCheckScoreRecord | ValueCheckScoreRowsInvalid | null {
  try {
    return recordOf(latestMonths(scoreRows));
  } catch (error) {
    return new ValueCheckScoreRowsInvalid(error);
  }
}

export class DrizzleValueCheckScoreReader implements ValueCheckScoreReader {
  constructor(private readonly database: ValueCheckScoreDatabase) {}

  async readActive(valueCheckTargetId: bigint): Promise<ValueCheckScoreRecord | null> {
    // 성적은 업체 키다(ADR 0123). 확인 대상 번호로 업체를 찾는다.
    return this.readForParty(sql`(
      select target.supplier_party_id from app.value_check_target target
       where target.value_check_target_id = ${valueCheckTargetId}::bigint)`);
  }

  /** 이번 달 선정이 읽는 길이다. 끝 12달만 낸다(`latestMonths`). */
  async readActiveForFirm(supplierPartyId: bigint): Promise<ValueCheckScoreRecord | null> {
    const answer = (await this.readActiveForFirms([supplierPartyId])).get(supplierPartyId) ?? null;
    if (answer instanceof ValueCheckScoreRowsInvalid) throw answer;
    return answer;
  }

  /** 업체 묶음의 성적을 한 문장으로 읽는다. 업체마다 끝 12달만 낸다(`latestMonths`). 넣을 공고 한 요청이 업체 수만큼 문장을 늘리지 않게 한다(ADR 0125, #1046). 성적이 없는 업체는 null이다. */
  async readActiveForFirms(supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, ValueCheckScoreRecord | ValueCheckScoreRowsInvalid | null>> {
    const byFirm = new Map<bigint, ValueCheckScoreRecord | ValueCheckScoreRowsInvalid | null>(supplierPartyIds.map((id) => [id, null]));
    if (supplierPartyIds.length === 0) return byFirm;
    const result = await this.database.execute(scoreRowsQuery(sql`= any(${bigintArrayLiteral(supplierPartyIds)}::bigint[])`));
    const grouped = new Map<bigint, ScoreRow[]>();
    for (const row of rows<ScoreRow & { supplier_party_id: string }>(result)) {
      const party = bigintValue(row.supplier_party_id);
      grouped.set(party, [...(grouped.get(party) ?? []), row]);
    }
    for (const [party, scoreRows] of grouped) byFirm.set(party, firmAnswerOf(scoreRows));
    return byFirm;
  }

  private async readForParty(party: SQL): Promise<ValueCheckScoreRecord | null> {
    return recordOf(rows<ScoreRow>(await this.database.execute(scoreRowsQuery(sql`= ${party}`))));
  }
}
