/** @module 책임: `core.reserve_price_draw`의 배열 한 줄을 후보 record로 펴고 원천 표시 코드(`CHC_YN`)를 뽑힘 여부로 옮긴다(ADR 0134). */
import { canonicalDecimal } from "@eatbid/domain";
import { sql } from "drizzle-orm";

import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { moneyValue } from "../../../infrastructure/drizzle/postgres-row-values";
import type { AuctionDrawCandidateRecord, AuctionDrawReader } from "../../application/auction-draw-reader";

interface DrawCandidateRow {
  readonly sequence: string;
  readonly ratio: string;
  readonly amount: string;
  readonly currency: string;
  readonly selection_code: string | null;
}

/** 원천이 `Y`·`N` 밖의 값을 보내면 뽑히지 않았다고 말하지 않는다(AGENTS 3). */
function selectedOf(code: string | null): boolean | null {
  if (code === "Y") return true;
  return code === "N" ? false : null;
}

export class DrizzleAuctionDrawReader implements AuctionDrawReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async findByRevision(revisionId: bigint): Promise<readonly AuctionDrawCandidateRecord[] | null> {
    // 네 배열은 표의 check가 길이를 맞추므로 한 번에 편다. 기본 키 한 줄 읽기이고 코드값은 후보마다 기본 키로 찾는다.
    const result = await this.database.execute(sql`
      select candidate.sequence, candidate.ratio::text as ratio, candidate.amount::text as amount, draw.currency, selection.code as selection_code
        from core.reserve_price_draw draw
        cross join lateral unnest(draw.candidate_sequences, draw.candidate_ratios, draw.candidate_amounts, draw.selection_code_value_ids)
          with ordinality as candidate(sequence, ratio, amount, selection_code_value_id, position)
        left join core.code_value selection on selection.code_value_id = candidate.selection_code_value_id
       where draw.auction_revision_id = ${revisionId}
       order by candidate.position
    `);
    const rows = result as unknown as readonly DrawCandidateRow[];
    if (rows.length === 0) return null;
    return rows.map((row) => ({
      sequence: row.sequence,
      baseRatio: canonicalDecimal(row.ratio, 6),
      amount: moneyValue(row.amount, row.currency, true),
      selected: selectedOf(row.selection_code),
    }));
  }
}
