/**
 * @module 책임: 묶음의 번호 계획에서 사업장 하나가 볼 값 한 칸을 만든다. 번호, 켜기 전에 보인 값, 번호 없이 내는 값, 값이 없는 까닭을 화면 상태로 옮긴다
 * (ADR 0148 결정 1·8·10).
 */
import { ruleValueOf, type BusinessValueRecord } from "../../../application/decide-business-value";
import { positionAmount, positionBaseRelativeRate } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { ledgerAmount } from "../../../application/auction-ledger-row";
import type { GroupPlan, TicketFacts } from "./plan-group-tickets";
import type { TicketTarget } from "./standing-tickets";
import type { GroupMember } from "./ticket-group";
import type { ShownValue, TicketList } from "./ticket-store";
import { assignedValueOf } from "./value-split-record";

/** 목록에서 물은 사업장이 넣을 수 없는 지역이면 값을 내지 않는다. 기다려도 오지 않으므로 계산 중이라고 말하지 않는다. */
const OUT_OF_AREA: BusinessValueRecord = { kind: "not-offered" };
const NOT_COMPUTED: BusinessValueRecord = { kind: "not-computed" };

export function ticketValueOf(plan: GroupPlan, member: GroupMember, target: TicketTarget, facts: TicketFacts | null): BusinessValueRecord {
  const ticket = plan.tickets.get(member.businessNumber);
  if (ticket !== undefined) return assignedValueOf(ticket, member.supplierPartyId);
  const shown = plan.shown.get(member.businessNumber);
  if (shown !== undefined) return shownValueOf(shown, target);
  switch (plan.unnumbered.get(member.businessNumber)) {
    case "own": return ownValueOf(member, target, facts);
    case "out-of-area": return OUT_OF_AREA;
    case "no-rule-value": return ruleValueOf(target.rule);
    default: return NOT_COMPUTED;
  }
}

/** 장부에 남은 %를 그대로 보인다. 기초금액이 정정됐으면 같은 %로 금액만 다시 만든다. */
function shownValueOf(shown: ShownValue, target: TicketTarget): BusinessValueRecord {
  return {
    kind: "value",
    method: shown.method,
    position: { amount: ledgerAmount(target.baseAmount, shown.baseRelativeRate), baseRelativeRate: shown.baseRelativeRate },
    source: { kind: "unassigned", methodVersion: shown.entry.methodVersion, entry: shown.entry },
  };
}

/** 번호를 주지 않는 공고에서 그 업체가 받을 값이다. K2, 기록이 모자라면 전국 규칙이고, 계산 중이면 다른 값으로 메우지 않는다. */
function ownValueOf(member: GroupMember, target: TicketTarget, facts: TicketFacts | null): BusinessValueRecord {
  const { supplierPartyId } = member;
  if (supplierPartyId === null) return ruleValueOf(target.rule);
  const list = facts?.lists.get(target.auctionAttemptId)?.get(supplierPartyId);
  if (list?.kind === "too-few-records") return ruleValueOf(target.rule);
  return list?.kind === "ready" ? learnedValueOf(list, target) : NOT_COMPUTED;
}

function learnedValueOf(list: Extract<TicketList, { readonly kind: "ready" }>, target: TicketTarget): BusinessValueRecord {
  const multiple = multipleText(list.ownCell);
  const baseRelativeRate = positionBaseRelativeRate(target.floorRate, multiple);
  return {
    kind: "value",
    method: "learned",
    position: { amount: positionAmount(target.baseAmount, target.floorRate, multiple), baseRelativeRate },
    source: {
      kind: "unassigned",
      methodVersion: list.modelVersion,
      entry: {
        auctionAttemptId: target.auctionAttemptId,
        supplierPartyId: list.supplierPartyId,
        method: "learned",
        methodVersion: list.modelVersion,
        floorRate: target.floorRate,
        baseRelativeRates: [baseRelativeRate],
        singleBaseRelativeRate: null,
        basisPeriod: list.trainingPeriod,
        basisObservedThrough: list.computedAt,
        basisCount: list.memoryRounds,
      },
    },
  };
}
