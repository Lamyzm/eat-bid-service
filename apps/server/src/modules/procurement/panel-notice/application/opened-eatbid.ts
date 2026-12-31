/**
 * @module 책임: 개찰한 공고에서 이 사업장이 받은 eatbid 값 하나와 그 값의 판정을 고른다(#1389). 결과 화면과 같은 다시 계산한 값이 먼저이고, 아직 없으면 마감
 * 전에 준 값을 실제 명단에 대본다.
 */
import type { Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import { belowFloorAmount } from "../../application/auction-ledger-row";
import type { AuctionRecord } from "../../application/auction-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { selectMyLedgerBusinesses, type MyLedgerBusiness } from "../../application/my-auction-ledger";
import type { GetMyAuctionReplayValues } from "../../application/my-auction-replay-values";
import { LEARNED_PICK_FLOOR_RATE } from "../../domain/learned-pick-table";
import { PAST_SPLIT_RULE_VERSION } from "../../shared/value-split/domain/past-value-split";
import { verdictOf, type OpenedRoster } from "./opened-roster";
import type { BeforeOpening, GivenEatbid, OpenedPanelNotice, PanelNoticeEatbid, PanelNoticeReplayedEatbid } from "./panel-notice-record";

/** 마감 전에 준 값을 읽는 port다. 공고 상세 개찰 전 칸과 같은 구현을 받는다. 마감된 공고에만 물으므로 화면 장부에 쓰지 않는다. */
export interface GivenValueReader {
  decide(input: {
    readonly workspaceId: bigint;
    readonly auction: AuctionRecord;
    readonly asOf: Temporal.Instant;
    readonly businesses: readonly MyLedgerBusiness[];
  }): Promise<BeforeOpening>;
}

export interface OpenedEatbidPorts {
  readonly snapshot: UnitOfWork;
  readonly businesses: RegisteredBusinessReader;
  readonly replay: Pick<GetMyAuctionReplayValues, "execute">;
  readonly given: GivenValueReader;
  /** 한 계정의 사업장끼리 값을 나누는가다(`EATBID_VALUE_SPLIT`, ADR 0142). */
  readonly splitsValues: boolean;
}

interface OpenedNotice {
  readonly workspaceId: bigint;
  /** 이용권 상태다. `none`이면 마감 전에 준 값을 읽지 않는다. 다시 계산한 값은 지난 공고의 값이라 이용권과 상관없다(PDR-0038 결정 4). */
  readonly pass: "active" | "none" | undefined;
  readonly business: MyLedgerBusiness;
  readonly auction: AuctionRecord;
  readonly asOf: Temporal.Instant;
  readonly round: AuctionLedgerFactRecord | undefined;
  readonly roster: OpenedRoster | null;
}

export type OpenedEatbidRecord = Pick<OpenedPanelNotice, "eatbid" | "replayBuildId" | "splitRule">;
type GivenEatbidRecord = Pick<OpenedPanelNotice, "eatbid" | "splitRule">;

/** 재생 성적은 하루 몇 번 만들어져 방금 개찰한 공고에는 아직 없다. 그때만 마감 전에 준 값을 명단에 대본다. */
export function openedEatbid(ports: OpenedEatbidPorts, notice: OpenedNotice): Effect.Effect<OpenedEatbidRecord, RegisteredBusinessForbidden | ProcurementDependencyUnavailable> {
  const { workspaceId, business, auction, round, roster } = notice;
  const floorRate = auction.terms?.floorRate ?? null;
  return Effect.gen(function* () {
    if (floorRate !== null && floorRate !== LEARNED_PICK_FLOOR_RATE) {
      return { eatbid: { state: "none", reason: "floor-rate-excluded" } as const, replayBuildId: null, splitRule: null };
    }
    const replayed = yield* ports.replay.execute({
      workspaceId,
      query: { registeredBusinessId: business.registeredBusinessId, auctionAttemptIds: [BigInt(auction.auctionId)] },
    });
    const replayBuildId = replayed.replayBuild?.buildId ?? null;
    const replay = replayed.values[0]?.replay;
    if (replay?.state === "value") {
      // 명단이 다른 개정본이면 결과와 같은 회차 요약의 하한으로 가린다. 그것도 모르면 진 값인지 하한미달인지 말하지 않는다.
      const facts = roster?.floorFacts ?? round;
      const below = facts === undefined ? null : belowFloorAmount(replay.value.amount, facts);
      const eatbid: PanelNoticeReplayedEatbid = {
        state: "value", modelId: replay.modelId, value: replay.value, basis: "replay",
        verdict: replay.won ? "won" : below === null ? null : below ? "below-floor" : "lost",
      };
      return { eatbid, replayBuildId, splitRule: replayed.splitRule };
    }
    if (notice.pass === "none" || !canReadGiven(auction)) return { eatbid: { state: "none", reason: "not-computed" } as const, replayBuildId, splitRule: null };
    const given = yield* Effect.tryPromise({ try: () => givenEatbid(ports, notice), catch: (cause) => new ProcurementDependencyUnavailable(cause) });
    return { ...given, replayBuildId };
  });
}

/**
 * 함께 넣은 형제가 있으면 형제가 받은 값으로 견준다. 열지 않고 넣어 배정받지 않은 사업장이 하나라도 있으면 낙찰을 가리지 않는다 — 그 사업장의 값은 재생
 * 성적이 나온 뒤 배정 규칙으로 다시 정해져(ADR 0142 결정 11) 지금의 판정이 뒤집힐 수 있다. 형제의 값을 읽지 못했을 때도 같다. 하한미달은 형제와 상관없어
 * 그대로 말한다.
 */
async function givenEatbid(ports: OpenedEatbidPorts, notice: OpenedNotice): Promise<GivenEatbidRecord> {
  const { workspaceId, auction, asOf, business, roster } = notice;
  const others = await otherBusinesses(ports, notice);
  const siblings = enteredWith(others, roster);
  const { rows } = await ports.given.decide({ workspaceId, auction, asOf, businesses: [business, ...siblings] });
  const givenTo = ({ registeredBusinessId }: MyLedgerBusiness) => rows.find((row) => row.registeredBusinessId === registeredBusinessId)?.eatbid;
  const cell = eatbidOf(givenTo(business));
  if (cell.state === "none") return { eatbid: cell, splitRule: null };
  const received = new Map(siblings.flatMap((sibling) => {
    const theirs = eatbidOf(givenTo(sibling));
    return theirs.state === "none" ? [] : [[sibling.supplierPartyId!, theirs.value.amount] as const];
  }));
  const verdict = roster === null ? null : verdictOf(roster, cell.value.amount, business.supplierPartyId, received);
  const settled = siblings.every((sibling) => !isUnread(givenTo(sibling)))
    && (received.size === 0 || [business, ...siblings].every((entry) => !isUnassignedValue(givenTo(entry))));
  // 다른 사업장과 나눈 값을 내거나 그 값으로 견줬다. 함께 넣은 형제가 없어도 이 사업장이 받은 값은 형제의 값을 비켜 정해졌다.
  const split = received.size > 0 || (others.length > 0 && isAssigned(givenTo(business)));
  return {
    eatbid: { ...cell, verdict: settled || verdict === "below-floor" ? verdict : null },
    splitRule: split ? PAST_SPLIT_RULE_VERSION : null,
  };
}

const isAssigned = (cell: GivenEatbid | undefined) => cell?.kind === "value" && cell.assigned === true;
/** 값은 있으나 배정받은 값이 아니다. 값이 없는 사업장은 견줄 것이 없어 해당하지 않는다. */
const isUnassignedValue = (cell: GivenEatbid | undefined) => cell?.kind === "value" && !isAssigned(cell);
/** 재료를 읽지 못해 값이 있었는지 모른다. */
const isUnread = (cell: GivenEatbid | undefined) => cell?.kind === "not-computed" && cell.readFailed === true;

/** 값을 나누는 서버에서 계정의 다른 업체들이다. 꺼진 서버는 다른 사업장을 보지 않아 판정과 계산 판이 지금과 같다. */
async function otherBusinesses(ports: OpenedEatbidPorts, { workspaceId, business }: OpenedNotice): Promise<readonly MyLedgerBusiness[]> {
  if (!ports.splitsValues) return [];
  const account = await ports.snapshot.run((handle) => selectMyLedgerBusinesses(ports.businesses, handle, workspaceId, null));
  return account.filter(({ supplierPartyId }) => supplierPartyId !== null && supplierPartyId !== business.supplierPartyId);
}

/** 이 공고에 함께 넣은 사업장이다. */
function enteredWith(others: readonly MyLedgerBusiness[], roster: OpenedRoster | null): readonly MyLedgerBusiness[] {
  const entered = new Set(roster?.rows.map((row) => row.supplierPartyId));
  return others.filter(({ supplierPartyId }) => supplierPartyId !== null && entered.has(supplierPartyId));
}

export function eatbidOf(cell: GivenEatbid | undefined): PanelNoticeEatbid {
  if (cell?.kind === "value" && cell.basis !== "live") {
    return { state: "value", modelId: cell.modelId, basis: cell.basis, value: { rate: cell.position.baseRelativeRate, amount: cell.position.amount } };
  }
  // 이용권이 없는 계정의 값은 부르는 쪽이 뺀다. 줄이 없으면 값을 만들지 못한 것으로만 말한다.
  return { state: "none", reason: cell === undefined || cell.kind === "no-pass" || cell.kind === "value" ? "not-computed" : cell.kind };
}

/** 이용권이 없는 계정(`none`)에는 마감 전에 준 값을 싣지 않는다. 값이 없는 까닭은 공고의 사실이라 그대로 둔다. */
export function givenEatbidFor(pass: "active" | "none" | undefined, eatbid: PanelNoticeEatbid): PanelNoticeEatbid {
  return pass === "none" && eatbid.state === "value" ? { state: "none", reason: "not-computed" } : eatbid;
}

/** 마감 전에 준 값은 마감 시각을 알 때만 묻는다. 모르는 채 물으면 그 use case가 지금 값을 골라 화면 장부에 남긴다. */
export const canReadGiven = (auction: AuctionRecord) => auction.deadlineAt !== null;
