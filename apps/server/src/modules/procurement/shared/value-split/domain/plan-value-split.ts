/**
 * @module 책임: 공고 하나에서 계정의 사업장마다 어느 배수 칸을 받을지 정하는 순서(번호 돌리기, 이어받기, 첫 값, 다음 값)와 원 단위 올림 뒤에도 금액이
 * 겹치지 않는다는 규칙을 소유한다(ADR 0142, #1347). 읽기·쓰기와 화면 칸은 모른다.
 */
import { widestGapCell, type SplitGain } from "./split-gain";

/** 배정 규칙의 판이다. 번호 돌리기, 다음 값 식, 이어받기 순서를 바꾸면 올린다. 이미 배정한 값은 판이 바뀌어도 그대로다. */
export const VALUE_SPLIT_RULE_VERSION = "split-1";

/**
 * 값을 정한 까닭이다. `own`은 그 사업장이 원래 받을 값 그대로, `next`는 이미 배정한 값 위에서 고른 다음 값, `carried`는 이 공고에서 전에 받은 배수를
 * 이어받은 것(기초금액 정정, 다시 등록, 같은 사업자번호가 다른 계정에서 먼저 받음)이다.
 */
export type SplitReason = "own" | "next" | "carried";

export interface SplitBusiness {
  readonly registeredBusinessId: bigint;
  /** 이 사업장 모델 값(K2·V6·B0)의 칸이다. 자기 기록으로 고른 값이 없으면 null이다. */
  readonly ownCell: number | null;
  /** 같은 사업자번호가 이 계정의 이 공고에서 전에 받은 칸이다. */
  readonly carriedCell: number | null;
  /** 이 계정에서는 받은 적이 없고, 같은 사업자번호가 다른 계정에서 먼저 받은 칸이다. */
  readonly elsewhereCell: number | null;
}

export interface PlannedSplit {
  readonly registeredBusinessId: bigint;
  readonly cell: number;
  readonly reason: SplitReason;
  /** 다음 값을 고를 때 지난 회차를 쓴 사업장이다. 회차 없이 정했으면 null이다. */
  readonly basisBusinessId: bigint | null;
}

export interface SplitPlanInput {
  readonly auctionAttemptId: bigint;
  /** 지금 공고를 열어 새로 배정할 사업장이다. 등록 순이다. */
  readonly unassigned: readonly SplitBusiness[];
  /** 계정의 활성 사업장 전부다(등록 순). 번호를 돌리는 단위다. */
  readonly businessIds: readonly bigint[];
  /** 이 공고·기초금액에서 첫 값을 이미 받은 사업장이다. 그 회차로 다음 값을 이어 고른다. 아직 없으면 null이다. */
  readonly firstBusinessId: bigint | null;
  /** 최근 1년 그 지역·품목에 넣은 사업장이다. 앞 번호를 받는다. */
  readonly recentIds: ReadonlySet<bigint>;
  /** 새 배정에 쓰지 못하는 칸이다: 이 공고·기초금액에 이미 배정한 칸과, 이번에 정하지 않는 사업장이 전에 받은 칸(그 값으로 이미 넣었을 수 있다). */
  readonly takenCells: readonly number[];
  /** 전국 규칙의 칸(1순위부터)이다. 규칙이 서지 않으면 비어 있다. */
  readonly ruleCells: readonly number[];
  /** 칸을 원 단위로 올린 금액이다. 겹침은 칸이 아니라 이 금액으로 판정한다. */
  readonly amountOf: (cell: number) => string;
  /** 지난 회차를 가진 사업장의 계산이다. 회차가 없으면 null이다. */
  readonly gainOf: (registeredBusinessId: bigint) => SplitGain | null;
}

/**
 * 순서가 결정이다.
 * 1. 이 공고에서 전에 받은 배수가 있으면 이어받는다. 이 계정에서 받은 배수를 모두 준 뒤에 같은 사업자번호가 다른 계정에서 받은 배수를 준다 — 섞으면
 *    새로 등록한 사업장이 이 계정에서 이미 보인 배수를 가져간다. 금액이 겹칠 때만 아래로 간다.
 * 2. 아직 배정한 값이 없으면 번호 순서로 처음 만나는 "자기 값 있는 사업장"이 그 값을 받는다. 자기 값이 아무도 없으면 전국 규칙 칸을 순서대로 쓴다.
 * 3. 나머지는 번호 순서로, 이미 배정한 값 위에서 낙찰 기대를 가장 많이 늘리는 칸을 받는다.
 * 줄 값이 하나도 없는 공고(자기 값도 전국 규칙도 없음)는 빈 목록이다 — 배정하지 않고 지금 상태를 그대로 둔다.
 */
export function planValueSplit(input: SplitPlanInput): readonly PlannedSplit[] {
  const taken = [...input.takenCells];
  const amounts = new Set(taken.map(input.amountOf));
  const blocked = (cell: number) => amounts.has(input.amountOf(cell));
  const planned: PlannedSplit[] = [];
  const give = (business: SplitBusiness, cell: number, reason: SplitReason, basisBusinessId: bigint | null) => {
    taken.push(cell);
    amounts.add(input.amountOf(cell));
    planned.push({ registeredBusinessId: business.registeredBusinessId, cell, reason, basisBusinessId });
  };

  const carry = (businesses: readonly SplitBusiness[], cellOf: (business: SplitBusiness) => number | null) => businesses.filter((business) => {
    const cell = cellOf(business);
    if (cell === null || blocked(cell)) return true;
    give(business, cell, "carried", null);
    return false;
  });
  const waiting = carry(carry(inTurn(input), (business) => business.carriedCell), (business) => business.elsewhereCell);
  if (taken.length === 0) {
    const head = waiting.findIndex((business) => business.ownCell !== null);
    if (head >= 0) {
      const [business] = waiting.splice(head, 1);
      give(business!, business!.ownCell!, "own", null);
    }
  }
  const basis = turnOf(input.auctionAttemptId, input.businessIds, input.recentIds).find((id) => input.gainOf(id) !== null) ?? null;
  const headBasis = planned.find((entry) => entry.reason === "own" && input.gainOf(entry.registeredBusinessId) !== null)?.registeredBusinessId;
  const first = input.firstBusinessId !== null && input.gainOf(input.firstBusinessId) !== null ? input.firstBusinessId : null;
  const gainBusiness = headBasis ?? first ?? basis;
  const gain = gainBusiness === null ? null : input.gainOf(gainBusiness);
  for (const business of waiting) {
    const fromRounds = gain !== null && taken.length > 0 ? gain.next(taken, blocked) : null;
    if (fromRounds !== null) {
      give(business, fromRounds, "next", gainBusiness);
      continue;
    }
    const rule = input.ruleCells.find((cell) => !blocked(cell));
    if (rule !== undefined) {
      // 자기 값이 없는 사업장이 원래 받을 값은 전국 규칙 1순위다. 자기 값이 있는 사업장에게 전국 규칙 칸은 옮긴 값이다.
      give(business, rule, business.ownCell === null && rule === input.ruleCells[0] ? "own" : "next", null);
      continue;
    }
    const spare = taken.length === 0 ? null : widestGapCell(taken, blocked);
    if (spare !== null) give(business, spare, "next", null);
  }
  return planned;
}

function inTurn(input: SplitPlanInput): readonly SplitBusiness[] {
  const byId = new Map(input.unassigned.map((business) => [business.registeredBusinessId, business]));
  return turnOf(input.auctionAttemptId, input.businessIds, input.recentIds).flatMap((id) => byId.get(id) ?? []);
}

/**
 * 이 공고의 번호 순서다. 최근 1년 그 지역·품목에 넣은 사업장이 먼저이고, 두 묶음 안에서는 등록 순을 공고 번호로 정한 만큼 돌린다 — 공고가 쌓이면 같은
 * 묶음의 사업장이 같은 횟수로 앞 번호를 받는다. 넣지 않을 공고의 앞 번호를 받아 다른 사업장의 값만 밀리는 일을 줄인다.
 */
export function turnOf(auctionAttemptId: bigint, businessIds: readonly bigint[], recentIds: ReadonlySet<bigint>): readonly bigint[] {
  const start = spread(auctionAttemptId);
  const rotated = (ids: readonly bigint[]) => ids.length === 0 ? [] : [...ids.slice(start % ids.length), ...ids.slice(0, start % ids.length)];
  return [...rotated(businessIds.filter((id) => recentIds.has(id))), ...rotated(businessIds.filter((id) => !recentIds.has(id)))];
}

/** 공고 번호를 흩는 FNV-1a다. 번호를 그대로 나누면 같은 날 잇달아 올라온 공고의 순서가 규칙적으로 이어진다. */
function spread(auctionAttemptId: bigint): number {
  let hash = 0x811c9dc5;
  for (const character of auctionAttemptId.toString(10)) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  }
  // 아래 비트만 쓰면 나머지가 치우친다. 위 비트를 섞어 내린다.
  return (hash ^ (hash >>> 15)) >>> 0;
}
