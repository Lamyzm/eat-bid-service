/**
 * @module 책임: 개정본의 예정가격·하한율과 `core.reserve_price_draw`의 배열 한 줄을 추첨 record로 펴고 원천 표시 코드(`CHC_YN`)를 뽑힘 여부로 옮긴다
 * (ADR 0134).
 */
import { canonicalDecimal } from "@eatbid/domain";
import { sql } from "drizzle-orm";

import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { bidRateValue, moneyValue } from "../../../infrastructure/drizzle/postgres-row-values";
import type { AuctionDrawReader, AuctionDrawRecord } from "../../application/auction-draw-reader";

type DrawRow = Readonly<{
  base_amount: string;
  planned_amount: string | null;
  floor_rate: string | null;
  revision_currency: string;
}> & (DrawCandidateColumns | Readonly<Record<keyof DrawCandidateColumns, null>>);

type DrawCandidateColumns = Readonly<{
  sequence: string;
  ratio: string;
  amount: string;
  draw_currency: string;
  selection_code: string | null;
}>;

/** 원천이 `Y`·`N` 밖의 값을 보내면 뽑히지 않았다고 말하지 않는다(AGENTS 3). */
function selectedOf(code: string | null): boolean | null {
  if (code === "Y") return true;
  return code === "N" ? false : null;
}

export class DrizzleAuctionDrawReader implements AuctionDrawReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  async findByRevision(revisionId: bigint): Promise<AuctionDrawRecord> {
    // 네 배열은 표의 check가 길이를 맞추므로 한 번에 편다. 기본 키 두 줄 읽기이고 코드값은 후보마다 기본 키로 찾는다. 후보가 없는 개정본도 예정가격은
    // 있을 수 있어 개정본에서 출발한다.
    const result = await this.database.execute(sql`
      select revision.base_amount::text as base_amount, revision.planned_amount::text as planned_amount, revision.floor_rate::text as floor_rate,
             revision.currency as revision_currency, candidate.sequence, candidate.ratio::text as ratio, candidate.amount::text as amount,
             draw.currency as draw_currency, selection.code as selection_code
        from core.auction_revision revision
        left join core.reserve_price_draw draw on draw.auction_revision_id = revision.auction_revision_id
        left join lateral unnest(draw.candidate_sequences, draw.candidate_ratios, draw.candidate_amounts, draw.selection_code_value_ids)
          with ordinality as candidate(sequence, ratio, amount, selection_code_value_id, position) on true
        left join core.code_value selection on selection.code_value_id = candidate.selection_code_value_id
       where revision.auction_revision_id = ${revisionId}
       order by candidate.position
    `);
    const rows = result as unknown as readonly DrawRow[];
    const [revision] = rows;
    if (revision === undefined) throw new TypeError("Auction draw revision is missing");
    const candidates = rows.flatMap((row) => row.sequence === null ? [] : [{
      sequence: row.sequence,
      baseRatio: canonicalDecimal(row.ratio, 6),
      amount: moneyValue(row.amount, row.draw_currency, true),
      selected: selectedOf(row.selection_code),
    }]);
    return {
      baseAmount: moneyValue(revision.base_amount, revision.revision_currency, true),
      plannedAmount: moneyValue(revision.planned_amount, revision.revision_currency, false),
      floorRate: bidRateValue(revision.floor_rate),
      candidates: candidates.length === 0 ? null : candidates,
    };
  }
}
