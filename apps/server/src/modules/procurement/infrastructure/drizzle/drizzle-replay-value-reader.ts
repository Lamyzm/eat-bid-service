/**
 * @module 책임: 다시 계산한 값 port를 활성 재생 성적 build의 달 성적(선정 입력)과 그 build의 공고 줄(`mart.value_model_score_round`)을 읽는
 * 두 문장으로 구현한다(ADR 0128).
 *
 * 공고 줄은 달 성적이 실린 build 번호로 읽는다 — 활성 build를 다시 묻지 않는다. 두 읽기 사이에 새 build가 활성화돼도 물린 성적 build는
 * 회수하지 않으므로(dataplane `value_check/store.py`) 같은 build의 두 모습을 읽는다. 서버는 mart를 읽기만 한다.
 */
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { LongComputation } from "../../../../platform/event-loop/long-computation";
import type {
  FirmReplayRecord,
  ReplayRoundRecord,
  ReplayValueReader,
  ReplayValuesRecord,
} from "../../application/auction-ledger-replay";
import { ValueCheckScoreRowsInvalid, type ValueCheckScoreReader } from "../../application/value-check-score-reader";
import { monthModelWinsOf } from "../../application/decide-value-model-selection";
import type { SelectableValueModel } from "../../domain/value-model-selection";
import { bigintValue } from "./postgres-row-values";

export interface ReplayValueDatabase {
  execute(query: SQL): Promise<unknown>;
}

type RoundRow = Readonly<{
  supplier_party_id: string;
  auction_attempt_id: string;
  model_id: SelectableValueModel;
  multiple_ten_thousandths: number;
  replay_awarded: boolean;
  in_sample: boolean;
}>;

function rows<Row>(result: unknown): readonly Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

/** PK(build, 업체, 공고, 모델)의 앞 세 열로 닿는다. 읽기 계획 검사(#375)가 같은 문장을 잰다. */
export function replayRoundsQuery(buildId: bigint, supplierPartyIds: readonly bigint[], auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
      select round.supplier_party_id::text as supplier_party_id, round.auction_attempt_id::text as auction_attempt_id,
             round.model_id, round.multiple_ten_thousandths, round.replay_awarded, round.in_sample
        from mart.value_model_score_round round
       where round.build_id = ${buildId}::bigint
         and round.supplier_party_id = any(${bigintArrayLiteral(supplierPartyIds)}::bigint[])
         and round.auction_attempt_id = any(${bigintArrayLiteral(auctionAttemptIds)}::bigint[])`;
}

export class DrizzleReplayValueReader implements ReplayValueReader {
  constructor(private readonly database: ReplayValueDatabase, private readonly scores: ValueCheckScoreReader) {}

  async read(
    input: { readonly supplierPartyIds: readonly bigint[]; readonly auctionAttemptIds: readonly bigint[] },
    work: LongComputation = new LongComputation(),
  ): Promise<ReplayValuesRecord> {
    if (input.supplierPartyIds.length === 0 || input.auctionAttemptIds.length === 0) return { build: null, byParty: new Map() };
    // 선정이 읽는 같은 길(끝 12달)이다. 넣을 공고의 이번 달 선정과 지난 달의 선정이 같은 성적 사슬에서 나와야 같은 업체가 같은 모델을 받는다.
    const scores = await this.scores.readActiveForFirms(input.supplierPartyIds);
    const found = [...scores.values()].flatMap((record) => {
      // 장부와 집계는 읽지 못한 업체를 `계산 전`으로 삼키면 있는 값을 없다고 말하고 합계도 틀린다. 그래서 여기서는 통째로 실패한다(`readReplayValues`).
      if (record instanceof ValueCheckScoreRowsInvalid) throw record;
      return record === null ? [] : [record];
    });
    const first = found[0];
    if (first === undefined) return { build: null, byParty: new Map() };
    const computedAt = found.reduce((late, record) => record.computedAt.epochMilliseconds > late.epochMilliseconds ? record.computedAt : late, first.computedAt);
    const result = await this.database.execute(replayRoundsQuery(first.buildId, input.supplierPartyIds, input.auctionAttemptIds));
    const rounds = new Map<bigint, Map<bigint, Map<SelectableValueModel, ReplayRoundRecord>>>();
    for (const row of rows<RoundRow>(result)) {
      if (work.due()) await work.turn();
      const party = bigintValue(row.supplier_party_id);
      const auction = bigintValue(row.auction_attempt_id);
      const byAuction = rounds.get(party) ?? new Map<bigint, Map<SelectableValueModel, ReplayRoundRecord>>();
      const byModel = byAuction.get(auction) ?? new Map<SelectableValueModel, ReplayRoundRecord>();
      byModel.set(row.model_id, {
        modelId: row.model_id,
        multipleTenThousandths: Number(row.multiple_ten_thousandths),
        won: row.replay_awarded,
        inSample: row.in_sample,
      });
      byAuction.set(auction, byModel);
      rounds.set(party, byAuction);
    }
    const byParty = new Map<bigint, FirmReplayRecord>();
    for (const [party, record] of scores) {
      if (record === null || record instanceof ValueCheckScoreRowsInvalid) continue;
      byParty.set(party, { months: monthModelWinsOf(record), rounds: rounds.get(party) ?? new Map() });
    }
    return { build: { buildId: first.buildId, computedAt }, byParty };
  }
}
