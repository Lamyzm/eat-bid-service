/**
 * @module 책임: 회차 명단 조회 use case와 그 실패 분류(없음·장애·무결성), 추첨을 물었을 때 하한과 줄마다의 하한미달 판정, 그리고 공개 전
 * 명단·번호·후보·예정가격을 싣지 않는 경계를 소유한다(ADR 0134).
 */
import { Temporal, type Clock, type Money } from "@eatbid/domain";
import { Effect } from "effect";
import type { AuctionDrawCandidateRecord, AuctionDrawReader, AuctionDrawRecord } from "../auction-roster/application/auction-draw-reader";
import type { AuctionId } from "../domain/auction-id";
import { rosterPublished } from "../shared/roster-publication/application/roster-publication";
import { belowFloorAmount, ledgerFloorOf, type LedgerValue } from "./auction-ledger-row";
import { AuctionRosterIntegrityError, type AuctionRosterReader, type AuctionRosterRecord } from "./auction-roster-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { AuctionNotFound } from "./find-auction";

export interface GetAuctionRosterInput {
  readonly auctionId: AuctionId;
  readonly revisionId: bigint | null;
  /** 참이면 줄마다 고른 번호와 예비가격 후보를 함께 답한다(`include=draw`). */
  readonly includeDraw: boolean;
}

/** 공개된 공고의 추첨이다. 후보를 관측하지 못했어도 예정가격과 하한은 말한다. */
interface PublishedDrawView {
  readonly plannedAmount: Money | null;
  /** 장부·공고 상세와 같은 셈의 하한이다. 예정가격이나 하한율을 모르거나 단가로 적힌 공고는 null이다. */
  readonly floor: LedgerValue | null;
  /** 줄의 `rosterOrdinal`마다 하한미달인가다. 금액이나 하한을 모르면 null이다. */
  readonly belowFloor: ReadonlyMap<number, boolean | null>;
}

/** `pending`은 명단 공개 전, `not-observed`는 공개됐지만 후보를 관측하지 못한 공고다. 둘을 합치면 "나중에 온다"와 "오지 않는다"가 섞인다. */
export type AuctionDrawView =
  | { readonly state: "pending" }
  | PublishedDrawView & { readonly state: "not-observed" }
  | PublishedDrawView & { readonly state: "observed"; readonly candidates: readonly AuctionDrawCandidateRecord[] };

export interface AuctionRosterView {
  readonly roster: AuctionRosterRecord;
  /** 추첨을 묻지 않았으면 key가 없다. */
  readonly draw?: AuctionDrawView;
}

/**
 * 공개 시각 전(또는 개찰 예정 시각을 모르는) 공고의 명단은 원천이 이미 보냈더라도 싣지 않는다. 마감 전 넣은 값이 새면 다른 업체의 입찰에
 * 쓰이므로, 차단을 원천의 침묵에 맡기지 않는다. 화면은 이 응답을 명단 미관측과 같게 읽는다.
 */
function withoutRoster(record: AuctionRosterRecord): AuctionRosterRecord {
  return { ...record, rows: [], award: null, sourceRosterSize: null };
}

export class GetAuctionRoster {
  constructor(
    private readonly reader: AuctionRosterReader,
    private readonly draws: AuctionDrawReader,
    private readonly clock: Clock,
  ) {}

  /** 공개 응답이 아니라 내부 record를 돌려준다. wire 직렬화는 presentation의 presenter가 한다(ADR 0045 결정 1). */
  execute(input: GetAuctionRosterInput): Effect.Effect<
    AuctionRosterView, AuctionNotFound | ProcurementDependencyUnavailable | AuctionRosterIntegrityError
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof AuctionRosterIntegrityError
        ? cause : new ProcurementDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((view) => view === null
      ? Effect.fail(new AuctionNotFound(input.auctionId))
      : Effect.succeed(view)));
  }

  private async read({ auctionId, revisionId, includeDraw }: GetAuctionRosterInput): Promise<AuctionRosterView | null> {
    const asOf = this.clock.now();
    const record = await this.reader.find({ auctionId, revisionId });
    if (record === null) return null;
    // 두 개정본의 시각이 모두 지나야 연다. 명단 reader는 개정본을 고정한 조회를 15분까지 재사용하는데, 공개 대기 20분보다 짧으므로 명단을 여는
    // 순간에 재사용된 시각은 개찰 예정이 지난 뒤에 읽은 값이다. 재사용 수명을 20분 이상으로 늘리면 이 전제가 깨진다.
    const published = rosterPublished(laterOf(record.openedAt, record.latestOpenedAt), asOf);
    const roster = published ? record : withoutRoster(record);
    if (!includeDraw) return { roster };
    if (!published) return { roster, draw: { state: "pending" } };
    return { roster, draw: drawOf(await this.draws.findByRevision(record.revisionId), record) };
  }
}

function drawOf(draw: AuctionDrawRecord, { rows }: AuctionRosterRecord): AuctionDrawView {
  const { plannedAmount, floorRate, candidates } = draw;
  const floor = ledgerFloorOf(draw);
  const published = {
    plannedAmount,
    floor,
    belowFloor: new Map(rows.map((row) => [
      row.rosterOrdinal,
      // 하한을 화면에 내지 못하는 공고에서는 무엇에 못 미쳤는지 말할 수 없다. 하루 응답의 `belowFloorCount`도 같다.
      floor === null || floorRate === null || plannedAmount === null || row.effectiveAmount === null
        ? null
        : belowFloorAmount(row.effectiveAmount, floorRate, plannedAmount),
    ])),
  };
  return candidates === null ? { state: "not-observed", ...published } : { state: "observed", ...published, candidates };
}

function laterOf(left: Temporal.Instant | null, right: Temporal.Instant | null): Temporal.Instant | null {
  if (left === null || right === null) return null;
  return Temporal.Instant.compare(left, right) >= 0 ? left : right;
}
